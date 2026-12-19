// v0.5.4: "Scan job description" also reads a job posting shown inside an embedded frame (the page around it often
// holds no job text), and the job title of a submitted application is the heading of the job posting, not the title
// the model wrote on the resume.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const src = fs.readFileSync(path.join(dir, 'panel.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
// --- jdCompose, on its own ---
const cut = (from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const { jdCompose, PAGE_HEADING } = eval('(() => {' + cut('const PAGE_HEADING', '// The job title read from the job posting') + '; return { jdCompose, PAGE_HEADING }; })()');
const POSTING = 'Senior Frontend Engineer (Angular, TypeScript)\nAnywhere in the world\nMust-have qualifications: 5+ years of frontend engineering experience with deep expertise in modern Angular and TypeScript. ' + 'Expert command of RxJS. '.repeat(20);
const top = { url: 'https://www.acme.com/careers/?gh_jid=7', title: 'Careers at Acme | Jobs', heading: 'Acme Careers', text: 'Join our rapidly growing team! Who we are.', width: 1500, height: 900 };
const frame = { url: 'https://job-boards.greenhouse.io/embed/job_app?for=acme', title: 'Job Application for Senior Frontend Engineer at Acme', heading: 'Senior Frontend Engineer (Angular, TypeScript)', text: POSTING, width: 900, height: 2000 };
let r = jdCompose(top, [frame]);
ok(r.heading === 'Senior Frontend Engineer (Angular, TypeScript)', 'the job title is the heading of the embedded job posting');
ok(r.jd.split('\n')[0] === r.heading && r.jd.split('\n')[1] === top.url && r.jd.split('\n')[2] === top.title, 'first lines: job title, page address, page title');
ok(/deep expertise in modern Angular/.test(r.jd) && /Join our rapidly growing team/.test(r.jd) && r.jd.indexOf('modern Angular') < r.jd.indexOf('Join our rapidly'), 'the job posting is in the text, before the page around it');
r = jdCompose(top, []);
ok(r.heading === '' && r.jd.split('\n')[0] === top.title && r.embedded === 0, 'a careers page heading is not taken for a job title: ' + JSON.stringify(r.jd.split('\n')[0]));
r = jdCompose({ ...top, heading: 'Mobile Engineer', text: POSTING }, []);
ok(r.heading === 'Mobile Engineer' && r.jd.split('\n')[0] === 'Mobile Engineer', 'a job posting in the page itself gives its own heading');
r = jdCompose({ ...top, heading: 'Mobile Engineer' }, [{ url: 'https://chat.example.net/widget', heading: 'Hi there', text: 'Welcome to Acme. ' + 'help '.repeat(20), width: 300, height: 200 }, { url: 'https://ads.example.net/x', heading: 'Buy now', text: 'x'.repeat(2000), width: 300, height: 250 }]);
ok(r.heading === 'Mobile Engineer' && r.embedded === 0 && !/Buy now|xxxx/.test(r.jd), 'a chat or advertising frame is ignored');
r = jdCompose({ ...top, text: POSTING }, [frame]);
ok(r.jd.split('modern Angular').length === 2, 'text that the page already shows is not added twice');
ok(['Acme Careers', 'Careers', 'Jobs at Acme', 'Join our team', 'Open positions', 'Current openings', 'Job opportunities'].every(h => PAGE_HEADING.test(h)), 'careers page headings are recognised');
ok(['Application Engineer', 'Home Health Aide', 'Careers Advisor', 'Senior Frontend Engineer', 'Job Coach'].every(h => !PAGE_HEADING.test(h)), 'job titles with similar words are kept');
// --- the panel ---
const FORM = `<header><h1>Acme Careers</h1></header><main><p>Join our rapidly growing team!</p><form><label for="a">First name</label><input id="a" required value="Jane">
<button type="submit">Submit application</button></form></main>`;
async function panel({ extra = {}, framed = true } = {}) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] }, ...extra };
  const site = page(FORM, 'https://www.acme.com/careers/?gh_jid=7'); const tabObj = { id: 1, url: 'https://www.acme.com/careers/?gh_jid=7', title: 'Careers at Acme' };
  const inner = page('<main><h1>Senior Frontend Engineer (Angular, TypeScript)</h1><div>' + POSTING + '</div></main>', 'https://job-boards.greenhouse.io/embed/job_app?for=acme');
  site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying!</h1><p>We have received your application.</p></main>'; }, 300); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt = {}) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ target, func, args = [] }) => { const out = [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }];
      if (framed && target.allFrames && func.name === 'jdProbe') out.push({ frameId: 9, result: await inner.eval('(' + func.toString() + ')')(...args) });
      return out; } }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  return { w, $, idle, store, st: () => $('status').textContent };
}
(async () => {
  let p = await panel();
  p.$('jdscan').click(); await p.idle();
  ok(/^JD saved · Job title: Senior Frontend Engineer \(Angular, TypeScript\) · read from the embedded job posting/.test(p.st()), 'status names the job title: ' + p.st());
  ok(/deep expertise in modern Angular/.test(p.store.jd) && p.store.jdTitle === 'Senior Frontend Engineer (Angular, TypeScript)', 'the saved job description holds the posting from the frame');
  p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
  ok(/\nJob title: Senior Frontend Engineer \(Angular, TypeScript\)\nJob description URL: https:\/\/www\.acme\.com\/careers\/\?gh_jid=7\n/.test(p.st()), 'the submitted application carries that title: ' + p.st().replace(/\n/g, ' | ').slice(0, 260));
  ok(p.store.submitted[0].title === 'Senior Frontend Engineer (Angular, TypeScript)' && !p.store.jdTitle, 'it is stored, and the title is cleared for the next job');
  // The title the model wrote on the resume no longer wins over the job posting.
  const res = { name: 'Jane_Doe_Resume.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==', lastModified: 1 };
  p = await panel({ extra: { jd: 'Senior Frontend Engineer\nhttps://www.acme.com/careers/?gh_jid=7\n' + POSTING, jdTitle: 'Senior Frontend Engineer', tailorSession: { jd: 'x', title: 'Senior Full Stack Engineer', resume: res, cover: null, facts: [], letter: '' } } });
  p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
  ok(/^Submitted successfully/.test(p.st()) && p.store.submitted[0].title === 'Senior Frontend Engineer', 'job posting title wins over the resume title: ' + JSON.stringify(p.store.submitted?.[0]?.title));
  // Typing in the job description box: the scanned title no longer applies.
  p = await panel({ extra: { jd: 'old', jdTitle: 'Old Job' } });
  p.$('jd').value = 'Another job, pasted by hand. ' + 'z'.repeat(300); p.$('jd').dispatchEvent(new p.w.Event('change')); await wait(100);
  ok(!p.store.jdTitle, 'a pasted job description drops the scanned title');
  // No frame: as before, with the careers heading not taken for a title.
  p = await panel({ framed: false });
  p.$('jdscan').click(); await p.idle();
  ok(/^JD saved$/.test(p.st()) && p.store.jd.split('\n')[1] === 'https://www.acme.com/careers/?gh_jid=7' && /Join our rapidly/.test(p.store.jd) && !/modern Angular/.test(p.store.jd) && !p.store.jdTitle, 'page without a job frame: saved as before: ' + p.st());
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
