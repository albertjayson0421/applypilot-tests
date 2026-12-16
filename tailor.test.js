// Tailored resume and cover letter (v0.4.91): one AI request per job writes both files as PDFs, following the uploaded prompt file
// for style. Facts come from the profile only: unknown skills, certifications and employers are removed in code, and a file with
// figures that the profile does not contain is held for the user's own approval.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
const T = require(path.join(dir, 'tailor.js'));
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<form><label for="a">First name</label><input id="a" required>
<label for="cv">Resume</label><input id="cv" type="file" required>
<label for="cl">Cover letter</label><input id="cl" type="file"></form>`;
const PROFILE = { info: 'Full name: Jane Doe\nFirst name: Jane\nEmail: jane@example.com\nPhone: +1 555 010 0000',
  resume: 'Senior Engineer | Acme Corp | Jan 2020 – Aug 2024\nBuilt React and Node.js services with PostgreSQL for 18,000 daily users; cut load time by 50%.\nBSc IT | State University | 2011 – 2015' };
const JD = 'Senior Full Stack Engineer at Hooli. ' + 'We need React, Node.js, Kubernetes and an AWS certification. '.repeat(6);
const ANSWER = (extra = '') => JSON.stringify({ title: 'Senior Full Stack Engineer', summary: 'With React and Node.js experience at Acme Corp, I build services for 18,000 daily users.' + extra,
  skills: [{ category: 'Frontend', items: ['React', 'Angular'] }, { category: 'Cloud', items: ['Kubernetes'] }],
  experience: [{ title: 'Senior Engineer', company: 'Acme Corp', dates: 'Jan 2020 – Aug 2024', location: '', overview: 'Internal platform.', bullets: ['Built **React** and Node.js services, cutting load time by **50%**.'] },
    { title: 'CTO', company: 'Initech', dates: '2019', location: '', overview: '', bullets: ['Led everything.'] }],
  education: [{ degree: 'BSc IT', school: 'State University', dates: '2011 – 2015', location: '' }], certifications: ['AWS Certified Solutions Architect'], languages: [],
  coverLetter: 'Dear Hiring Team,\n\nAt Acme Corp I built React services.\n\nSincerely,\nJane Doe', company: 'Hooli', gaps: ['Kubernetes'] });
const SAVED = { name: 'saved-resume.pdf', size: 4, type: 'application/pdf', lastModified: 1, base64: 'JVBERg==' };
async function panel({ tailor, jd = JD, answer = ANSWER(), refAnswer = answer, tailorNow = true }) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {};
  w.URL.createObjectURL = () => 'blob:test'; // not in jsdom
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: PROFILE, memory: { facts: {}, knowledge: [] }, jd, resumeAttachment: SAVED, ...(tailor ? { tailor } : {}) };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  const seen = { refCalls: 0, opened: [], tailorCalls: 0, sent: null, items: [] };
  w.fetch = async (url, opt) => { const m = JSON.parse(opt.body).messages; let content;
    if (/^You write a REFERENCE EXAMPLE/.test(m[0].content)) { seen.refCalls++; content = refAnswer; }
    else if (/^You tailor/.test(m[0].content)) { seen.tailorCalls++; seen.sent = JSON.parse(m[1].content); content = answer; }
    else content = JSON.stringify(JSON.parse(m[1].content).fields.map(f => ({ id: f.id, value: 'x' })));
    return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async (o) => { seen.opened.push(o.url); } }, downloads: { download: async (o) => { (seen.saved = seen.saved || []).push(o); } },
    scripting: { executeScript: async ({ func, args = [] }) => { for (const a of args.flat(2)) if (a && typeof a === 'object' && a.attachment) seen.items.push(a); let result = await site.eval('(' + func.toString() + ')')(...args); /* jsdom cannot attach files: an upload with a file counts as filled */ if (seen.fileOk && Array.isArray(result) && Array.isArray(args[1])) result = result.map((r, k) => (args[1][k]?.attachment ? 'Filled' : r)); return [{ frameId: 0, result }]; } }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  seen.asked = 0; w.confirm = (m) => { if (!/Tailor your resume and cover letter for this job\?/.test(m)) return true; seen.asked++; return tailorNow; };
  await wait(300); $('scan').click(); await idle();
  const card = (re) => [...w.document.querySelectorAll('#fields > *')].find(c => re.test(c.textContent));
  return { w, $, idle, seen, store, card };
}
const PROMPT = { name: 'prompt.txt', text: 'Summary starts with "With". I possess all the certifications required by the JD. Generate project descriptions.' };
(async () => {
  // Code-level fact check
  const r = T.buildTailored('```json\n' + ANSWER(' I have 12 years of experience.') + '\n```', PROFILE, []);
  ok(r.removed.join('|') === 'skill: Angular|skill: Kubernetes|certification: AWS Certified Solutions Architect|employer: Initech', 'skills, certification and employer missing from the profile are removed: ' + r.removed.join('|'));
  ok(r.figures.join() === '12' && !r.figures.includes('50') && !r.figures.includes('18000'), 'a figure missing from the profile is reported, profile figures are not: ' + r.figures);
  ok(r.data.experience.length === 1 && r.data.skills.length === 1 && r.data.skills[0].items.join() === 'React', 'only supported content stays in the resume');
  const pdf = Buffer.from(r.resume.base64, 'base64').toString('latin1');
  ok(pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF') && r.resume.type === 'application/pdf' && r.resume.size === pdf.length, 'resume is a PDF record');
  ok(/\(JANE DOE\)/.test(pdf) && pdf.includes('Acme Corp') && !pdf.includes('Initech') && !pdf.includes('Angular') && !pdf.includes('AWS Certified'), 'PDF text holds the kept content only');
  { const start = Number(pdf.match(/startxref\n(\d+)/)[1]); const offs = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n /g)].map(m => Number(m[1]));
    ok(pdf.slice(start, start + 4) === 'xref' && offs.length > 5 && offs.every((o, i) => pdf.slice(o).startsWith((i + 1) + ' 0 obj')), 'PDF cross-reference table points at every object'); }
  ok(r.cover && Buffer.from(r.cover.base64, 'base64').toString('latin1').includes('Dear Hiring Team,'), 'cover letter PDF holds the letter');
  { const ref = T.buildReference(ANSWER(' I have 12 years of experience.'), PROFILE, []); const t = Buffer.from(ref.file.base64, 'base64').toString('latin1');
    ok(ref.file.name === 'REFERENCE_EXAMPLE_resume_not_for_submission.pdf' && !t.includes('Dear Hiring Team') && (t.match(/REFERENCE EXAMPLE - NOT FOR SUBMISSION/g) || []).length === 2 * (t.match(/\/Type \/Page /g) || []).length, 'reference example is marked at the top and bottom of every page');
    ok(t.includes('NOT IN YOUR PROFILE') && ref.missing.includes('skill: Kubernetes') && ref.missing.includes('employer: Initech') && ref.missing.includes('figures 12') && t.includes('Initech'), 'reference example keeps the content and lists what the profile does not show: ' + ref.missing.join('|')); }
  { const two = T.buildTailored(ANSWER() + '\n\nNote: {"draft": true} needs review.', PROFILE, []);
    ok(two.data.experience.length === 1, 'text and a second object after the JSON do not break the answer'); }
  { const ref = T.buildReference(ANSWER(), PROFILE, []); const c = Buffer.from(ref.cover.base64, 'base64').toString('latin1');
    ok(ref.cover.name === 'REFERENCE_EXAMPLE_cover_letter_not_for_submission.pdf' && c.includes('Dear Hiring Team,') && (c.match(/REFERENCE EXAMPLE - NOT FOR SUBMISSION/g) || []).length === 2, 'reference cover letter is its own marked PDF'); }
  { let e = ''; try { T.buildTailored('sorry, no', PROFILE, []); } catch (x) { e = x.message; } ok(/JSON/.test(e), 'an answer without JSON is an error: ' + e); }

  // Panel: one click generates, tailors and attaches
  let p = await panel({ tailor: { on: true, prompt: PROMPT } });
  p.$('generate').click(); await p.idle();
  let note = p.w.document.body.textContent;
  p.$('generatefill').click(); await p.idle();
  ok(!p.seen.items.some(a => /^Jane_Doe/.test(a.attachment.name)), 'one-click fill does not attach a tailored file before the user has approved it');
  ok(/View the file, then tick Approve for filling\./.test(note), 'the card asks the user to view and approve');
  p.$('approve1').checked = true; p.$('approve2').checked = true; p.$('fill').click(); await p.idle();
  ok(p.seen.tailorCalls === 1 && p.seen.sent.styleRules === PROMPT.text && p.seen.sent.jobDescription === JD && p.seen.sent.profile.resume === PROFILE.resume, 'one tailoring request carries the prompt file, the profile and the job description');
  ok(/Tailored for this job\. View the file, then tick Approve for filling\. Left out because your profile does not show it: skill: Angular/.test(note), 'the card says what was left out');
  const sent = Object.fromEntries(p.seen.items.map(a => [a.question.replace(/\W/g, ''), a.attachment]));
  ok(sent.Resume?.name === 'Jane_Doe_Resume.pdf' && sent.Resume.base64.startsWith('JVBERi0'), 'the tailored resume PDF is what Fill attaches: ' + sent.Resume?.name);
  ok(sent.Coverletter?.name === 'Jane_Doe_Cover_Letter.pdf', 'the tailored cover letter is attached to the cover letter field: ' + sent.Coverletter?.name);
  ok([...p.w.document.querySelectorAll('button')].filter(b => /^View tailored (resume|cover letter)$/.test(b.textContent)).length === 2, 'each tailored file has a View button');
  p.$('generate').click(); await p.idle();
  ok(p.seen.tailorCalls === 1, 'the same job description is not tailored twice');
  { const find = (re) => [...p.w.document.querySelectorAll('button')].find(x => re.test(x.textContent)); const before = p.seen.items.length;
    find(/^View reference resume/).click(); await p.idle();
    ok(p.seen.refCalls === 1 && p.seen.opened.length === 1 && /Reference resume opened/.test(p.$('status').textContent), 'the reference resume takes one request and opens in a tab');
    find(/^View reference cover letter/).click(); await p.idle();
    ok(p.seen.refCalls === 1 && p.seen.opened.length === 2 && /Reference cover letter opened/.test(p.$('status').textContent), 'the reference cover letter opens in its own tab without a second request');
    ok(p.seen.items.length === before && p.$('answer1').value === 'Jane_Doe_Resume.pdf', 'the reference example is not attached and does not replace the tailored resume'); }
  { const boxes = [...p.w.document.querySelectorAll('.tailor-confirm input')];
    ok(boxes.map(b => b.value).join('|') === 'skill: Angular|skill: Kubernetes|certification: AWS Certified Solutions Architect', 'left-out skills and certifications can be confirmed, employers cannot: ' + boxes.map(b => b.value).join('|'));
    boxes[1].checked = true; p.w.document.querySelector('.tailor-confirm button').click(); await p.idle();
    const left = [...p.w.document.querySelectorAll('.tailor-confirm input')].map(b => b.value).join('|');
    ok(p.seen.tailorCalls === 2 && p.store.memory.knowledge.includes('Confirmed skill: Kubernetes') && left === 'skill: Angular|certification: AWS Certified Solutions Architect', 'a confirmed skill is saved in Memory and kept after the rewrite: ' + left); }

  // Skills the reference example used can be confirmed from the card
  p = await panel({ tailor: { on: true, prompt: PROMPT }, refAnswer: ANSWER().replace('"Kubernetes"]', '"Kubernetes", "Twilio"]') });
  p.$('generate').click(); await p.idle();
  [...p.w.document.querySelectorAll('button')].find(x => /^View reference resume/.test(x.textContent)).click(); await p.idle();
  { const boxes = [...p.w.document.querySelectorAll('.tailor-confirm input')].map(b => b.value);
    ok(boxes.includes('skill: Twilio') && boxes.includes('skill: Angular') && !boxes.some(x => /^employer|^figures/.test(x)), 'skills from the reference example join the confirm list: ' + boxes.join('|')); }

  // The reference is used only after the user states that all of it is true
  { const btn = () => p.w.document.querySelector('.tailor-all button'); const before = p.store.memory.knowledge.length;
    ok(/The reference contains, beyond your profile: .*skill: Twilio/.test(p.w.document.querySelector('.tailor-all').textContent), 'the card lists what the reference adds beside the statement');
    btn().click(); await p.idle();
    ok(/Tick the statement first/.test(p.$('status').textContent) && p.store.memory.knowledge.length === before && p.$('answer1').value === 'Jane_Doe_Resume.pdf' && !!btn(), 'without the tick nothing is saved and the normal tailored resume stays');
    const old = p.seen.opened.length; p.w.document.querySelector('.tailor-all input').checked = true; btn().click(); await p.idle();
    const k = p.store.memory.knowledge;
    ok(k.includes('Confirmed skill: Twilio') && k.some(x => /^Confirmed experience: .*Initech/.test(x)), 'with the tick the reference content is saved as verified knowledge');
    ok(!btn() && !p.w.document.querySelector('.tailor-confirm') && ![...p.w.document.querySelectorAll('button')].some(x => /^View reference/.test(x.textContent)) && !p.$('approve1').checked, 'the reference controls go away and the file still waits for approval');
    [...p.w.document.querySelectorAll('button')].find(x => /^View tailored resume$/.test(x.textContent)).click(); await p.idle();
    p.$('generatefill').click(); await p.idle();
    ok(!p.seen.items.some(a => /^Jane_Doe/.test(a.attachment.name)), 'the confirmed file is not attached before the user approves it');
    p.seen.fileOk = true; p.$('tailorFolder').value = 'C:\\Applied\\..\\2026?/'; p.$('tailorFolder').onchange(); await p.idle();
    p.$('approve1').checked = true; p.$('fill').click(); await p.idle();
    const att = p.seen.items.find(a => a.attachment.name === 'Jane_Doe_Resume.pdf')?.attachment; const t = att ? Buffer.from(att.base64, 'base64').toString('latin1') : '';
    ok((p.seen.saved || []).length === 1 && p.seen.saved[0].filename === 'Applied/2026/Jane_Doe_Resume.pdf', 'the confirmed file is copied to the chosen folder inside Downloads: ' + JSON.stringify((p.seen.saved || []).map(x => x.filename)));
    ok(!!att && !/REFERENCE EXAMPLE|NOT IN YOUR PROFILE/.test(t) && t.includes('Twilio') && t.includes('Initech') && p.seen.tailorCalls === 1, 'after approval the confirmed reference is attached as a clean file with its content: ' + !!att); }

  // A copy of each attached tailored file goes to Downloads
  p = await panel({ tailor: { on: true, prompt: PROMPT } }); p.seen.fileOk = true;
  p.$('generate').click(); await p.idle();
  ok(!(p.seen.saved || []).length, 'nothing is saved before a file is attached');
  p.$('approve1').checked = true; p.$('approve2').checked = true; p.$('fill').click(); await p.idle();
  ok((p.seen.saved || []).map(x => x.filename).sort().join('|') === 'Jane_Doe_Cover_Letter.pdf|Jane_Doe_Resume.pdf' && p.seen.saved[0].url.startsWith('data:application/pdf;base64,JVBERi0'), 'a copy of each attached tailored file is saved to Downloads: ' + (p.seen.saved || []).map(x => x.filename).join('|'));

  // Confirmed Memory lines reach the tailoring request even when Memory is long
  { const filler = Array.from({ length: 40 }, (_, i) => 'Note ' + i + ': ' + 'x'.repeat(400));
    const sent = JSON.parse(T.tailorMessages('style', PROFILE, [...filler, 'Confirmed skill: Twilio', 'Confirmed experience: Lead Engineer, Initech. Built billing.'], JD)[1].content).profile.verifiedKnowledge;
    ok(sent.startsWith('Confirmed skill: Twilio\nConfirmed experience: Lead Engineer, Initech') && sent.includes('Note 39: '), 'confirmed lines go first and a long Memory is still sent: ' + sent.length); }

  // After Scan form the user chooses: tailored files or the saved ones
  p = await panel({ tailor: { on: true, prompt: PROMPT } });
  ok(p.seen.asked === 1 && p.seen.tailorCalls === 1 && /Tailored files are ready/.test(p.$('status').textContent) && p.$('answer1').value === 'Jane_Doe_Resume.pdf' && !p.$('approve1').checked, 'OK after the scan writes the tailored files at once: ' + p.$('status').textContent);
  p.$('generate').click(); await p.idle();
  ok(p.seen.tailorCalls === 1 && p.$('answer1').value === 'Jane_Doe_Resume.pdf', 'Generate keeps the files made after the scan');
  p = await panel({ tailor: { on: true, prompt: PROMPT }, tailorNow: false });
  ok(p.seen.asked === 1 && p.seen.tailorCalls === 0 && /saved resume and cover letter will be used/.test(p.$('status').textContent), 'Cancel after the scan keeps the saved files');
  p.$('generatefill').click(); await p.idle();
  ok(p.seen.tailorCalls === 0 && p.seen.items.some(a => a.attachment.name === 'saved-resume.pdf'), 'after Cancel, Generate does not tailor and the saved resume is attached');
  p = await panel({});
  ok(p.seen.asked === 0 && /fields detected/.test(p.$('status').textContent), 'no question when tailoring is not set up');

  // The resume step sits between Scan form and Generate answers
  p = await panel({ tailor: { on: true, prompt: PROMPT }, tailorNow: false });
  { const step = p.$('tailorStep'); const pos = (x) => x.compareDocumentPosition(step);
    ok(!step.hidden && (pos(p.$('scan')) & 4) && (pos(p.$('generate')) & 2) && /saved files will be used/.test(step.textContent), 'the resume step is shown after Scan form and before Generate answers');
    [...step.querySelectorAll('button')].find(x => /^Tailor resume and cover letter/.test(x.textContent)).click(); await p.idle();
    const names = [...step.querySelectorAll('button')].map(x => x.textContent);
    ok(p.seen.tailorCalls === 1 && /Tailored files are ready: Jane_Doe_Resume\.pdf, Jane_Doe_Cover_Letter\.pdf/.test(step.textContent) && names.includes('View tailored resume') && names.includes('View tailored cover letter') && names.some(x => /^View reference resume/.test(x)) && !p.$('fields').querySelector('.tailor-confirm') && ![...p.$('fields').querySelectorAll('button')].some(x => /^View (tailored|reference)/.test(x.textContent)), 'the step tailors and holds the view, reference and confirm controls; the cards do not');
    [...step.querySelectorAll('button')].find(x => x.textContent === 'Use my saved files instead').click(); await p.idle();
    ok(/saved files will be used/.test(step.textContent) && p.$('answer1').value === 'saved-resume.pdf', 'the step can go back to the saved files: ' + p.$('answer1').value);
    p.$('generate').click(); await p.idle();
    ok(p.seen.tailorCalls === 1 && p.$('answer1').value === 'saved-resume.pdf', 'Generate then keeps the saved files'); }
  p = await panel({});
  ok(p.$('tailorStep').hidden, 'the step is hidden when tailoring is not set up');

  // A figure that is not in the profile holds the file back
  p = await panel({ tailor: { on: true, prompt: PROMPT }, answer: ANSWER(' I raised throughput by 37%.') });
  p.$('generatefill').click(); await p.idle();
  ok(/Not found in your profile, check these in the file: figures 37/.test(p.w.document.body.textContent), 'unsupported figure is named on the card');
  ok(!p.seen.items.some(a => a.attachment.name === 'Jane_Doe_Resume.pdf'), 'a file with an unsupported figure is not attached by the one-click fill');

  // Off, or prerequisites missing: the saved file is used
  p = await panel({});
  p.$('generatefill').click(); await p.idle();
  ok(p.seen.tailorCalls === 0 && p.seen.items.some(a => a.attachment.name === 'saved-resume.pdf'), 'tailoring off: no request, saved resume attached');
  p = await panel({ tailor: { on: true, prompt: PROMPT }, jd: '' });
  p.$('generate').click(); await p.idle(); note = p.w.document.body.textContent;
  p.$('generatefill').click(); await p.idle();
  ok(p.seen.tailorCalls === 0 && /Not tailored: add the job description\. The saved file is used\./.test(note) && p.seen.items.some(a => a.attachment.name === 'saved-resume.pdf'), 'no job description: not tailored, saved resume attached');
  p = await panel({ tailor: { on: true, prompt: PROMPT }, answer: 'I cannot do that' });
  p.$('generate').click(); await p.idle(); note = p.w.document.body.textContent;
  p.$('generatefill').click(); await p.idle();
  ok(/Tailoring failed \(Tailoring: the model did not return JSON\)\. The saved file is used\./.test(note) && p.seen.items.some(a => a.attachment.name === 'saved-resume.pdf'), 'failed tailoring falls back to the saved resume and says so');

  // Profile page: switch and prompt file are saved
  p = await panel({});
  p.$('tailorOn').checked = true; p.$('tailorOn').dispatchEvent(new p.w.Event('change')); await wait(50);
  ok(p.store.tailor?.on === true, 'the switch is saved');
  process.exit(bad ? 1 : 0);
})();
