// v0.5.21 (We Work Remotely / Code4AI, 2026-12-20): the job board wrote the company as "Code4AI", the company's own site says
// "CodeForAI", and the Apply button led to the board's registration page. The other spelling is now searched and matched, a
// sentence of the job description is searched when nothing convincing came back, and a sign-in gate is said plainly.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const TEXT = 'At Code4AI, you will directly train frontier AI models to reason, debug, and write production-grade Python like a senior engineer. Create complex programming challenges across algorithms, data structures, backend logic, and APIs to test model boundaries.';
function env({ company = 'Code4AI', gated = true, results }) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { tavily: [] };
  w.$ = id => w.document.getElementById(id); w.status = () => {};
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  w.tab = async () => ({ url: 'https://board.example.com/remote-jobs/code4ai-python-coding-ai-trainer' });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { gated, links: [{ url: 'https://board.example.com/job-seekers/account/register?alert=x', label: 'Apply now' }], url: 'https://board.example.com/remote-jobs/code4ai-python-coding-ai-trainer', title: 'Remote Python Coding AI Trainer at ' + company, heading: 'Python Coding AI Trainer', text: TEXT, jobs: [{ title: 'Python Coding AI Trainer', company }] } : { title: 'Python Coding AI Trainer', company, links: [] };
  w.ai = async m => JSON.stringify(JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 70, kind: 'unknown', reason: 'mock' })));
  w.fetch = async (url, init = {}) => { if (/api\.tavily\.com/.test(url)) { const body = JSON.parse(init.body); calls.tavily.push(body); return { ok: true, json: async () => ({ results: results(body) }) }; } return { ok: false, status: 404, json: async () => ({}) }; };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8'));
  return { w, calls, rows: () => [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent), all: () => w.document.getElementById('joblinkresults').textContent };
}
const OWN = { url: 'https://codeforai.tech/apply/python-coding-ai-trainer', title: 'Python Coding AI Trainer - CodeForAI', content: 'Apply to train AI models to code at CodeForAI.' };
const COPY = { url: 'https://www.indeed.com/viewjob?jk=zz998877', title: 'Python Coding AI Trainer - Code4AI - Indeed', content: 'Code4AI is hiring.' };
(async () => {
  { const { w } = env({ results: () => [] });
    ok(w.finderCompanyNames('Code4AI')[0] === 'CodeForAI' && w.finderCompanyNames('CodeForAI')[0] === 'Code4AI' && w.finderCompanyNames('Johnson & Johnson')[0] === 'Johnson and Johnson', 'other spellings: 4/For, &/and');
    ok(!w.finderCompanyNames('Acme Robotics Inc.').length && !w.finderCompanyNames('Scale AI').length, 'an ordinary name has no other spelling (no extra search)');
    ok(w.finderGate('https://board.example.com/job-seekers/account/register?alert=x', 'https://board.example.com/jobs/1') && !w.finderGate('https://codeforai.tech/login', 'https://board.example.com/jobs/1') && !w.finderGate('https://board.example.com/jobs/1/apply', 'https://board.example.com/jobs/1'), 'a same-site registration link is a sign-in gate; other links are not');
    const ph = w.finderPhrase(TEXT);
    ok(ph.split(' ').length >= 6 && TEXT.includes(ph) && !/"/.test(ph), 'a run of words is taken from the job description as written: ' + ph);
    const sc = w.researchScore({ title: 'Python Coding AI Trainer', company: 'Code4AI' }, { ...OWN, raw: '' }, null);
    ok(sc.score >= 85 && /employer site/.test(sc.reason) && /company matches/.test(sc.reason), 'the site under the other spelling counts as the employer: ' + sc.score + ' · ' + sc.reason);
  }
  // The employer's page is only returned for the other spelling.
  { const e = env({ results: b => /CodeForAI/.test(b.query) ? [OWN] : b.include_domains ? [] : [COPY] });
    await e.w.searchJob('application', new AbortController().signal);
    const r = e.rows();
    console.log(r[0]?.slice(0, 140));
    ok(e.calls.tavily.some(b => /^CodeForAI Python Coding AI Trainer apply$/.test(b.query)) && /also searched as "CodeForAI"/.test(e.all()), 'the other spelling is searched and the diagnostics say so');
    ok(/codeforai\.tech\/apply/.test(r[0]) && /Best application candidate/.test(e.all()), 'the employer page found that way is ranked first');
    ok(/The application link is behind sign-in/.test(e.all()) && /Sign in on the site/.test(e.all()), 'the results say the Apply link is behind sign-in');
    ok(!/account\/register/.test(r.join(' ')), 'the registration page is not offered as an application');
  }
  // Nothing convincing: a sentence from the job description is searched once, in quotes.
  { const e = env({ company: 'Acme Robotics Inc.', gated: false, results: () => [] });
    await e.w.searchJob('application', new AbortController().signal);
    const q = e.calls.tavily.map(b => b.query), quoted = q.filter(x => /^"[^"]{20,}"$/.test(x) && TEXT.includes(x.slice(1, -1)));
    ok(quoted.length === 1 && q.length === 5 && !/behind sign-in/.test(e.all()), 'one quoted sentence search is added, no gate notice: ' + q.length + ' searches');
  }
  // The page reader takes the company from "… at Company" in the page title, not from a class name elsewhere on the page.
  { const w = page('<html><head><title>Remote Python Coding AI Trainer at Code4AI</title></head><body><nav><span class="company-name">podcasthub</span></nav><main><h1>Python Coding AI Trainer</h1><p>Text.</p></main></body></html>', 'https://board.example.com/x');
    w.eval(fs.readFileSync(path.join(dir, 'search.js'), 'utf8'));
    ok(w.eval('catchJobFacts()').company === 'Code4AI', 'page reader: company from the page title');
  }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
