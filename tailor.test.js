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
<label for="cl">Cover letter</label><input id="cl" type="file">
<label for="w">Why do you want this job?</label><textarea id="w"></textarea></form>`;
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
async function panel({ tailor, jd = JD, answer = ANSWER(), refAnswer = answer, tailorNow = true, extra = {}, cut = 0, junk = 0 }) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {};
  w.URL.createObjectURL = () => 'blob:test'; // not in jsdom
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: PROFILE, memory: { facts: {}, knowledge: [] }, jd, resumeAttachment: SAVED, ...(tailor ? { tailor } : {}), ...extra };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  const seen = { refCalls: 0, opened: [], tailorCalls: 0, sent: null, items: [] };
  w.fetch = async (url, opt) => { const m = JSON.parse(opt.body).messages; let content;
    if (/^You write a REFERENCE EXAMPLE/.test(m[0].content)) { seen.refCalls++; seen.ref = JSON.parse(m[1].content); content = seen.refCalls <= junk ? 'Sure! Here is your resume.' : refAnswer; (seen.limits = seen.limits || []).push(JSON.parse(opt.body).max_tokens); if (seen.refCalls <= cut) return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'length', message: { content: refAnswer.slice(0, 40) } }] }) }; }
    else if (/^You tailor/.test(m[0].content)) { seen.tailorCalls++; seen.sent = JSON.parse(m[1].content); content = answer; }
    else { seen.gen = JSON.parse(m[1].content); seen.genSystem = m[0].content; content = JSON.stringify(seen.gen.fields.map(f => ({ id: f.id, value: 'x' }))); }
    return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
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

  // Panel: OK after the scan writes the files; they are used only after the user confirms them
  const step = (p) => p.$('tailorStep'); const stepBtn = (p, re) => [...step(p).querySelectorAll('button')].find(x => re.test(x.textContent));
  let p = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { memory: { facts: {}, knowledge: ['Confirmed skill: OldThing'], answers: {} } } });
  { const pos = (x) => x.compareDocumentPosition(step(p));
    ok(p.seen.asked === 1 && p.seen.refCalls === 1 && p.seen.tailorCalls === 0, 'OK after the scan writes the resume and cover letter in one request');
    ok(p.seen.ref.styleRules === PROMPT.text && p.seen.ref.jobDescription === JD && p.seen.ref.profile.resume === PROFILE.resume && p.seen.ref.profile.verifiedKnowledge === '', 'the request carries the prompt file, profile and job description, and no permanent Memory');
    ok(!step(p).hidden && (pos(p.$('scan')) & 4) && (pos(p.$('generate')) & 2) && /written for this job/.test(step(p).textContent) && /They contain, beyond your profile: /.test(step(p).textContent), 'the resume step sits between Scan form and Generate answers and lists what goes beyond the profile');
    ok(p.$('answer1').value === 'saved-resume.pdf' && !p.$('approve1').checked && /waiting in the resume step/.test(p.w.document.body.textContent), 'before confirmation the card still shows the saved file and is not approved');
    stepBtn(p, /^View reference resume/).click(); stepBtn(p, /^View reference cover letter/).click(); await wait(50);
    ok(p.seen.opened.length === 2 && p.seen.refCalls === 1, 'both reference files open without another request');
    p.$('generatefill').click(); await p.idle();
    ok(!p.seen.items.some(a => a.attachment), 'one-click fill attaches no file while the written files wait for confirmation');
    stepBtn(p, /^Use these files/).click(); await p.idle();
    ok(/Tick the statement first/.test(p.$('status').textContent) && !p.store.tailorSession && p.$('answer1').value === 'saved-resume.pdf', 'without the tick nothing is used');
    step(p).querySelector('.tailor-all input').checked = true; stepBtn(p, /^Use these files/).click(); await p.idle();
    const ses = p.store.tailorSession;
    ok(!!ses && ses.resume.name === 'Jane_Doe_Resume.pdf' && ses.facts.some(x => /^Confirmed experience: /.test(x)) && p.store.memory.knowledge.join('|') === 'Confirmed skill: OldThing', 'with the tick the files and their content are kept for this application, and permanent Memory is unchanged');
    ok(p.$('answer1').value === 'Jane_Doe_Resume.pdf' && p.$('answer2').value === 'Jane_Doe_Cover_Letter.pdf' && !p.$('approve1').checked && /Confirmed files for this application/.test(step(p).textContent) && !stepBtn(p, /^View reference/) && !!stepBtn(p, /^View tailored resume$/), 'the confirmed files are on the cards, ready to be filled');
    p.$('scan').click(); await p.idle();
    ok(p.seen.asked === 1 && p.seen.refCalls === 1 && p.$('answer1').value === 'Jane_Doe_Resume.pdf' && /confirmed files for this application are kept/.test(p.$('status').textContent) && !!p.store.tailorSession, 'a rescan keeps the confirmed files and asks nothing: ' + p.$('status').textContent);
    p.seen.fileOk = true; p.$('tailorFolder').value = 'C:\\Applied\\..\\2026?/'; p.$('tailorFolder').onchange(); await p.idle();
    p.$('generatefill').click(); await p.idle();
    const att = p.seen.items.find(a => a.attachment?.name === 'Jane_Doe_Resume.pdf')?.attachment; const t = att ? Buffer.from(att.base64, 'base64').toString('latin1') : '';
    ok(!!att && !/REFERENCE EXAMPLE|NOT IN YOUR PROFILE/.test(t), 'one-click fill attaches the confirmed resume as a clean file, with no second approval');
    { const names = (p.seen.saved || []).map(x => x.filename); const title = JSON.parse(ANSWER()).title; const esc = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      ok(names.length === 2 && new RegExp('^Applied/2026/' + esc + '-\\d{4}-\\d{2}-\\d{2}-\\d{2}-\\d{2}-\\d{2}\\.pdf$').test(names[0]) && new RegExp('^Applied/2026/' + esc + ' Cover Letter-\\d{4}(-\\d{2}){5}\\.pdf$').test(names[1]), 'copies named by job title and date-time go to the chosen folder inside Downloads: ' + JSON.stringify(names)); }

    // Reopening the panel: the application's files are still there
    const kept = JSON.parse(JSON.stringify(ses));
    let q = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorSession: kept } });
    ok(q.seen.asked === 0 && q.seen.refCalls === 0 && q.$('answer1').value === 'Jane_Doe_Resume.pdf', 'after reopening the panel the confirmed files are used again without a question');
    q.$('generate').click(); await q.idle();
    ok(/^Confirmed /.test(q.seen.gen?.confirmedForThisApplication || '') && /confirmedForThisApplication/.test(q.seen.genSystem || '') && q.$('answer1').value === 'Jane_Doe_Resume.pdf', 'Generate answers receives the confirmed content');
    q.$('jd').value = ''; q.$('jd').dispatchEvent(new q.w.Event('change')); await wait(150);
    ok(!q.store.tailorSession && q.$('answer1').value === 'saved-resume.pdf' && !/Confirmed files/.test(step(q).textContent), 'emptying the job description box deletes them (as Clear JD did): ' + q.$('answer1').value);
    q = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorSession: JSON.parse(JSON.stringify(ses)) } });
    q.$('clearall').click(); await q.idle();
    ok(!q.store.tailorSession && step(q).hidden, 'Clear All deletes them');
    q = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorSession: JSON.parse(JSON.stringify(ses)) } });
    q.$('jdscan').click(); await q.idle();
    ok(!q.store.tailorSession && /JD saved/.test(q.$('status').textContent) && q.$('answer1').value === 'saved-resume.pdf', 'scanning a job description deletes them: ' + q.$('status').textContent);
    q = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorSession: JSON.parse(JSON.stringify(ses)) } });
    q.$('tailorOn').checked = false; q.$('tailorOn').dispatchEvent(new q.w.Event('change')); await wait(100); q.$('generate').click(); await q.idle();
    ok(!!q.store.tailorSession && q.$('answer1').value === 'Jane_Doe_Resume.pdf', 'nothing else deletes them (switch off, Generate)'); }

  // Confirmed Memory lines reach the tailoring request even when Memory is long
  { const filler = Array.from({ length: 40 }, (_, i) => 'Note ' + i + ': ' + 'x'.repeat(400));
    const sent = JSON.parse(T.tailorMessages('style', PROFILE, [...filler, 'Confirmed skill: Twilio', 'Confirmed experience: Lead Engineer, Initech. Built billing.'], JD)[1].content).profile.verifiedKnowledge;
    ok(sent.startsWith('Confirmed skill: Twilio\nConfirmed experience: Lead Engineer, Initech') && sent.includes('Note 39: '), 'confirmed lines go first and a long Memory is still sent: ' + sent.length); }

  // Cancel after the scan keeps the saved files; the step can still tailor, and go back
  p = await panel({ tailor: { on: true, prompt: PROMPT }, tailorNow: false });
  ok(p.seen.asked === 1 && p.seen.refCalls === 0 && /saved resume and cover letter will be used/.test(p.$('status').textContent) && /saved files will be used/.test(step(p).textContent), 'Cancel after the scan keeps the saved files');
  stepBtn(p, /^Tailor resume and cover letter/).click(); await p.idle();
  ok(p.seen.refCalls === 1 && !!stepBtn(p, /^Use these files/), 'the step can still write the files');
  stepBtn(p, /^Use my saved files instead/).click(); await p.idle();
  p.$('generatefill').click(); await p.idle();
  ok(p.seen.refCalls === 1 && p.seen.items.some(a => a.attachment?.name === 'saved-resume.pdf'), 'back on the saved files, Generate does not tailor and the saved resume is attached');

  // Not set up, or prerequisites missing: the saved file is used
  p = await panel({});
  ok(p.seen.asked === 0 && step(p).hidden && /fields detected/.test(p.$('status').textContent), 'no question and no step when tailoring is not set up');
  p.$('generatefill').click(); await p.idle();
  ok(p.seen.refCalls === 0 && p.seen.items.some(a => a.attachment?.name === 'saved-resume.pdf'), 'tailoring off: no request, saved resume attached');
  p = await panel({ tailor: { on: true, prompt: PROMPT }, jd: '' });
  ok(p.seen.refCalls === 0 && /Not tailored: add the job description\. The saved file is used\./.test(p.w.document.body.textContent), 'no job description: not tailored, and the card says so');
  p = await panel({ tailor: { on: true, prompt: PROMPT }, answer: 'I cannot do that' });
  ok(p.seen.refCalls === 2 && /Tailoring failed \(Tailoring: the model did not return JSON\)\. The model answered in the wrong format, twice; try again later or choose another model in Settings\. The saved file is used\./.test(p.w.document.body.textContent), 'an answer that is not JSON, twice: no third request, falls back to the saved resume and says so: ' + p.seen.refCalls);
  // v0.4.117: one answer that is not JSON is asked for again
  p = await panel({ tailor: { on: true, prompt: PROMPT }, junk: 1 });
  ok(p.seen.refCalls === 2 && !!stepBtn(p, /^Use these files/), 'an answer that is not JSON is asked for once more, and the files are written: ' + p.seen.refCalls);

  // v0.4.114: an answer cut off at the length limit is asked for once more with twice the room
  p = await panel({ tailor: { on: true, prompt: PROMPT }, cut: 1 });
  ok(p.seen.refCalls === 2 && p.seen.limits.join() === '8000,16000' && !!stepBtn(p, /^Use these files/), 'a cut-off answer is asked for again with a higher limit, and the files are written: ' + p.seen.limits);
  p = await panel({ tailor: { on: true, prompt: PROMPT }, cut: 2 });
  ok(p.seen.refCalls === 2 && /Tailoring failed \(Provider returned incomplete answer \(finish reason: length\) · answer text \d+ characters, reasoning \d+ characters\)\. The model stopped before finishing, also with the higher length limit; choose another model in Settings\. The saved file is used\./.test(p.w.document.body.textContent), 'cut off twice: no third request, the card says to choose another model');
  // v0.4.121: the higher limit is remembered for these models, so the next job starts with it
  { const SCOPE = 'https://openrouter.ai/api/v1/chat/completions|paid/model|';
    p = await panel({ tailor: { on: true, prompt: PROMPT }, cut: 1 });
    ok(p.store.tailorLong === SCOPE, 'after a cut-off answer the higher limit is remembered for these models: ' + p.store.tailorLong);
    p = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorLong: SCOPE } });
    ok(p.seen.refCalls === 1 && p.seen.limits.join() === '16000' && !!stepBtn(p, /^Use these files/), 'the next job asks once, with the higher limit from the start: ' + p.seen.limits);
    p = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorLong: SCOPE }, cut: 1 });
    ok(p.seen.refCalls === 1 && /also with the higher length limit/.test(p.w.document.body.textContent), 'cut off at the higher limit: no second request, the card says so');
    p = await panel({ tailor: { on: true, prompt: PROMPT }, extra: { tailorLong: 'https://openrouter.ai/api/v1/chat/completions|other/model|' } });
    ok(p.seen.limits.join() === '8000', 'other models start with the normal limit again: ' + p.seen.limits); }

  // Profile page: switch and prompt file are saved
  p = await panel({});
  p.$('tailorOn').checked = true; p.$('tailorOn').dispatchEvent(new p.w.Event('change')); await wait(50);
  ok(p.store.tailor?.on === true, 'the switch is saved');
  process.exit(bad ? 1 : 0);
})();
