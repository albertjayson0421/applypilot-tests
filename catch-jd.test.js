// v0.5.20: on a page that lists several jobs the page reader cannot know which job is meant. Job Finder now catches the job details
// from the job description the user entered, and "Find original application URL" then searches for that job without reading the page.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const src = fs.readFileSync(path.join(dir, 'search.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const LABELLED = 'Job Title: Senior RPA Developer\nCompany: Acme Robotics Inc.\nLocation: Makati, Philippines\nEmployment type: Full-time\nSalary: PHP 120,000 - 150,000 per month\n\nYou will build bots with UiPath. This role is remote.';
const PROSE = 'We are growing fast.\n\nGlobex Systems is hiring a Backend Engineer to build APIs in Cebu. This is a full-time hybrid role paying $90,000 - $110,000 per year.\n\nRequirements: Node.js, SQL.';
// The page lists three other jobs: none of them may leak into the result.
const LIST = '<html><head><title>Jobs</title></head><body><main><h1>Data Analyst</h1><a href="https://boards.greenhouse.io/other/jobs/1">Apply</a><h2>Office Manager</h2><h2>QA Lead</h2></main></body></html>';
(async () => {
  const w0 = page('<p></p>'); w0.eval(src); const T = n => w0.eval(n);
  let j = T('jobFactsFromText')(LABELLED);
  ok(j.title === 'Senior RPA Developer' && j.company === 'Acme Robotics Inc.' && j.location === 'Makati, Philippines' && j.from.title === 'label', 'labelled lines are read: ' + [j.title, j.company, j.location].join(' / '));
  ok(j.salary === 'PHP 120,000 - 150,000 per month' && j.employmentType === 'Full-time' && j.workplace === 'Remote' && j.description === LABELLED, 'salary, type, workplace; the description is the text itself');
  j = T('jobFactsFromText')('Senior Backend Engineer at Acme Robotics\nWe build robots.\n' + 'x '.repeat(40));
  ok(j.title === 'Senior Backend Engineer' && j.company === 'Acme Robotics', '"Title at Company" on the first line: ' + j.title + ' / ' + j.company);
  j = T('jobFactsFromText')('Backend Engineer\nhttps://jobs.example.com/jobs/42\nSome text ' + 'y '.repeat(40));
  ok(j.title === 'Backend Engineer' && j.url === 'https://jobs.example.com/jobs/42', 'a scanned job description gives its title and address');
  j = T('jobFactsFromText')(PROSE);
  ok(!j.title && j.company === 'Globex Systems' && j.salary === '$90,000 - $110,000 per year' && j.workplace === 'Hybrid', 'plain wording: company from "is hiring", no title guessed from a sentence: ' + JSON.stringify([j.title, j.company]));
  const c = T('jobFactsCheck')(j, { title: 'Backend Engineer', company: 'Initech', location: 'Cebu', salary: '$1' });
  ok(c.title === 'Backend Engineer' && c.from.title === 'ai' && c.location === 'Cebu' && c.company === 'Globex Systems' && c.salary === '$90,000 - $110,000 per year', 'AI values are kept only when the text contains them: ' + JSON.stringify([c.title, c.company, c.location, c.salary]));
  const l = T('jobFactsCheck')(T('jobFactsFromText')(LABELLED), { title: 'UiPath', company: 'UiPath' });
  ok(l.title === 'Senior RPA Developer' && l.company === 'Acme Robotics Inc.', 'a labelled value is never replaced by the AI');

  // In the panel.
  const mk = async ({ aiFail = false } = {}) => {
    const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
    w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
    const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, searchConfig: { key: 't', consent: true }, profile: { info: 'First name: Jane' }, memory: { facts: {}, knowledge: [] } };
    const site = page(LIST, 'https://board.example.com/jobs'); const seen = { ai: [], tavily: [], injected: [] };
    w.fetch = async (url, opt = {}) => {
      if (/api\.tavily\.com/.test(url)) { seen.tavily.push(JSON.parse(opt.body)); return { ok: true, json: async () => ({ results: [{ url: 'https://boards.greenhouse.io/globexsystems/jobs/77', title: 'Backend Engineer - Globex Systems', content: 'Globex Systems is hiring a Backend Engineer.' }] }) }; }
      if (/openrouter/.test(url)) { const b = JSON.parse(opt.body); seen.ai.push(b); if (aiFail) return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
        const first = /Extract facts/.test(b.messages[0].content);
        return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: first ? JSON.stringify({ title: 'Backend Engineer', company: 'Globex Systems', location: 'Cebu', workplace: '', employmentType: '', salary: '' }) : JSON.stringify(JSON.parse(b.messages[1].content).candidates.map(x => ({ id: x.id, similarity: 90, kind: 'application', reason: 'mock' }))) } }] }) }; }
      return { ok: false, status: 404, json: async () => ({}) };
    };
    w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
      permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ id: 1, url: 'https://board.example.com/jobs', title: 'Jobs' }], create: async () => {} },
      scripting: { executeScript: async ({ func, args = [] }) => { seen.injected.push(func.name); return [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }]; } }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
    w.addEventListener('error', e => console.log('script error:', e.message));
    for (const x of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, x), 'utf8'); w.document.body.append(s); }
    const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 400 && !$('spinner').hidden; i++) await wait(50); };
    await wait(300);
    return { w, $, idle, seen, store };
  };
  let p = await mk();
  p.$('catchtext').value = PROSE; p.$('catchjd').click(); await p.idle();
  let card = p.$('jobcatch').textContent;
  console.log('status:', p.$('status').textContent.replace(/\n/g, ' | '));
  ok(/Job title\s*Backend Engineer/.test(card) && /Company\s*Globex Systems/.test(card) && /Location\s*Cebu/.test(card) && !/Data Analyst|Office Manager|QA Lead/.test(card), 'the card shows the job of the entered text, nothing from the page that lists other jobs');
  ok(p.seen.ai.length === 1 && !p.seen.injected.length && /read by AI from your text; check it/.test(card), 'one AI request, the page is not read: ' + p.seen.ai.length + ' AI, injected ' + JSON.stringify(p.seen.injected));
  ok(p.$('findertitle').value === 'Backend Engineer' && p.$('findercompany').value === 'Globex Systems', 'title and company are handed to the search');
  p.$('findapplication').click(); await p.idle();
  const res = p.$('joblinkresults').textContent;
  ok(!p.seen.injected.includes('scanPublicJob') && !/boards\.greenhouse\.io\/other/.test(res) && /globexsystems\/jobs\/77/.test(res) && /the open page is not read/.test(res), 'the search looks for the caught job and ignores the page\'s own Apply link');
  ok(p.seen.tavily.every(b => /Backend Engineer/.test(b.query)), 'the searches use the caught title');
  p.$('catchclear').click(); await wait(50);
  ok(!p.$('jobcatch').textContent && !p.$('findertitle').value && !p.w.eval('finderJob'), 'Clear caught job: searches read the page again');
  // Labelled text needs no AI; an empty box uses the Apply tab's job description.
  p = await mk();
  p.$('jd').value = LABELLED; p.$('catchjd').click(); await p.idle();
  ok(p.seen.ai.length === 0 && /Job title\s*Senior RPA Developer/.test(p.$('jobcatch').textContent), 'labelled text from the Apply tab: no AI request');
  // AI unavailable: what the text states plainly is still shown, and it says so.
  p = await mk({ aiFail: true });
  p.$('catchtext').value = PROSE; p.$('catchjd').click(); await p.idle();
  ok(/Company\s*Globex Systems/.test(p.$('jobcatch').textContent) && /Job title\s*Not found/.test(p.$('jobcatch').textContent) && /AI could not be asked/.test(p.$('status').textContent), 'AI unavailable: plain facts shown, title marked not found');
  p.$('catchtext').value = 'short'; p.$('jd').value = ''; p.$('catchjd').click(); await p.idle();
  ok(/Enter the job description first/.test(p.$('status').textContent), 'no text: asks for the job description');
  // v0.5.24: Clear all empties Job Finder and nothing else.
  p = await mk();
  p.$('jd').value = 'apply tab text'; p.$('catchtext').value = PROSE; p.$('catchjd').click(); await p.idle(); p.$('findapplication').click(); await p.idle();
  p.$('finderfilter').value = 'globex'; p.$('finderview').value = 'exact';
  const before = JSON.stringify(p.store);
  ok(p.$('joblinkresults').children.length > 0 && p.$('jobcatch').children.length > 0, 'before Clear all: a caught job and results are shown');
  p.$('finderclear').click(); await p.idle();
  ok(!p.$('catchtext').value && !p.$('findertitle').value && !p.$('findercompany').value && !p.$('finderfilter').value && p.$('finderview').value === 'all' && !p.$('jobcatch').children.length && !p.$('joblinkresults').children.length, 'Clear all empties the text box, the caught job, the overrides, the filter and the results');
  ok(JSON.stringify(p.store) === before && p.$('jd').value === 'apply tab text' && /Job Finder cleared/.test(p.$('status').textContent), 'saved settings, keys, profile and the Apply tab are untouched');
  p.$('finderreport').click(); await p.idle();
  ok(/Run a search first/.test(p.$('status').textContent), 'the last search is forgotten: Report problem asks for a new search');
  p.seen.injected.length = 0; p.$('findapplication').click(); await p.idle();
  ok(p.seen.injected.includes('scanPublicJob') && !/the open page is not read/.test(p.$('joblinkresults').textContent), 'after Clear all a search reads the open page again');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
