// v0.5.19: Job Finder checks the employer's own list of open jobs on its application system (Greenhouse, Lever, Ashby, Workable,
// SmartRecruiters, Recruitee). A job found there is open now and is ranked first, also when the web search did not return it.
// A different seniority level no longer counts as the same job. No network: fetch and ai are mocked.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
function env({ links = [], results, feeds = {}, aiReply }) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { ai: [], tavily: [], feeds: [] };
  w.$ = id => w.document.getElementById(id); w.status = () => {};
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  w.tab = async () => ({ url: 'https://www.linkedin.com/jobs/view/123456' });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { links, url: 'https://www.linkedin.com/jobs/view/123456', title: 'Senior Backend Engineer | LinkedIn', heading: 'Senior Backend Engineer', text: 'We are hiring.', jobs: [{ title: 'Senior Backend Engineer', company: 'Acme Robotics Inc.', location: { address: { addressLocality: 'Manila' } } }] } : { title: 'Senior Backend Engineer', company: '', links: [] };
  w.ai = async m => { calls.ai.push(m); return JSON.stringify(aiReply(m)); };
  w.fetch = async (url, init = {}) => {
    if (/api\.tavily\.com/.test(url)) { const body = JSON.parse(init.body); calls.tavily.push(body); return { ok: true, json: async () => ({ results: results(body) }) }; }
    calls.feeds.push(url); const hit = Object.keys(feeds).find(k => url.split('?')[0] === k);
    return hit ? { ok: true, status: 200, json: async () => feeds[hit] } : { ok: false, status: 404, json: async () => ({}) };
  };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8'));
  const rows = () => [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent), all = () => w.document.getElementById('joblinkresults').textContent;
  return { w, calls, rows, all };
}
const BOARD = { url: 'https://www.indeed.com/viewjob?jk=abc12345', title: 'Senior Backend Engineer - Acme Robotics - Indeed', content: 'Senior Backend Engineer at Acme Robotics.' };
const LEAD = { url: 'https://boards.greenhouse.io/acmerobotics/jobs/111', title: 'Lead Backend Engineer - Acme Robotics', content: 'Acme Robotics is hiring a Lead Backend Engineer in Manila.' };
const GH = { jobs: [{ title: 'Lead Backend Engineer', absolute_url: 'https://boards.greenhouse.io/acmerobotics/jobs/111', location: { name: 'Manila' } }, { title: 'Senior Backend Engineer', absolute_url: 'https://boards.greenhouse.io/acmerobotics/jobs/222', location: { name: 'Cebu' } }, { title: 'Senior Backend Engineer', absolute_url: 'https://boards.greenhouse.io/acmerobotics/jobs/333', location: { name: 'Manila, Philippines' } }] };
const same = m => JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 70, kind: 'unknown', reason: 'mock' }));
(async () => {
  { const { w } = env({ results: () => [], aiReply: same });
    ok(w.finderTitleMatch('Senior RPA Developer (Work from Home)', 'Senior RPA Developer') === 1 && w.finderTitleMatch('Sr. Backend Engineer', 'Senior Backend Engineer') === 1 && w.finderTitleMatch('Software Engineer II', 'Software Engineer 2') === 1, 'the same title written another way is a full match');
    ok(w.finderTitleMatch('Senior Backend Engineer', 'Lead Backend Engineer') < .8 && w.finderTitleMatch('Senior Backend Engineer', 'Backend Engineer') < .8, 'another seniority level is not the same job');
    const refs = w.finderBoardRefs(['https://job-boards.greenhouse.io/embed/job_app?for=acklen&token=1', 'https://apply.workable.com/hunt-st/j/6926E29134/apply/', 'https://jobs.smartrecruiters.com/oneclick-ui/company/SGS/publication/x', 'https://tether.recruitee.com/o/x', 'https://jobs.eu.lever.co/initech/abc', 'https://jobs.ashbyhq.com/ramp/1'], 'Acme Robotics Inc.').map(r => r.sys + ':' + r.slug + (r.known ? '' : '?') + (r.eu ? ' eu' : ''));
    ok(['greenhouse:acklen', 'workable:hunt-st', 'smartrecruiters:sgs', 'recruitee:tether', 'lever:initech eu', 'ashby:ramp'].every(x => refs.includes(x)), 'employer boards are read from addresses: ' + refs.filter(x => !x.includes('?')).join(', '));
    ok(refs.includes('greenhouse:acmerobotics?') && refs.includes('lever:acme-robotics?'), 'and guessed from the company name');
  }
  // The web search returns only a job board copy and another role: the employer's own list still gives the application page.
  {
    const e = env({ results: body => body.include_domains ? [LEAD] : [BOARD], feeds: { 'https://boards-api.greenhouse.io/v1/boards/acmerobotics/jobs': GH }, aiReply: same });
    await e.w.searchJob('application', new AbortController().signal);
    const r = e.rows();
    console.log(r.slice(0, 3).map(x => x.slice(0, 150)).join('\n'));
    ok(/jobs\/333/.test(r[0]) && /open now in the employer's own job list \(greenhouse\)/.test(r[0]) && /same location/.test(r[0]), 'the open job in the same place is ranked first');
    ok(/jobs\/222/.test(r[1]), 'the same title in another place comes second');
    ok(r.findIndex(x => /jobs\/111/.test(x)) > 1 && /different seniority level/.test(r.find(x => /jobs\/111/.test(x))), 'the Lead role is ranked below and marked as another level');
    ok(/Best application candidate/.test(e.all()) && /Found in the employer's own list of open jobs \(greenhouse\): this job is open now/.test(e.all()), 'the best candidate says where it was found');
    ok(e.calls.tavily.length <= 4 && e.calls.ai.length === 1, 'no extra search or AI request: ' + e.calls.tavily.length + ' searches, ' + e.calls.ai.length + ' AI');
    ok(/Employer's job list \(greenhouse: acmerobotics.*3 open jobs, 2 with this title/.test(e.all()), 'the diagnostics name the list that was read');
    ok(e.calls.feeds.every(u => /^https:\/\/(boards-api\.greenhouse\.io|api\.(eu\.)?lever\.co|api\.ashbyhq\.com|apply\.workable\.com|api\.smartrecruiters\.com|[a-z0-9-]+\.recruitee\.com|www\.careers-page\.com\/api\/v1\.0\/c|[a-z0-9-]+\.careers-page\.com)\//.test(u)), 'only the public job-list addresses are requested');
  }
  // A board the page itself links to is trusted: the AI calling it unrelated does not remove it.
  { const e = env({ links: [{ url: 'https://jobs.ashbyhq.com/acme/zzz', label: 'Apply on company site' }], results: () => [BOARD], feeds: { 'https://api.ashbyhq.com/posting-api/job-board/acme': { jobs: [{ title: 'Senior Backend Engineer', jobUrl: 'https://jobs.ashbyhq.com/acme/9f8e', location: 'Remote', isListed: true }, { title: 'Hidden', jobUrl: 'https://jobs.ashbyhq.com/acme/h', isListed: false }] } },
      aiReply: m => JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 5, kind: 'unrelated', reason: 'mock' })) });
    await e.w.searchJob('application', new AbortController().signal);
    const top = e.rows().find(x => /acme\/9f8e/.test(x));
    ok(top && / 9\d\/100 · application/.test(top), 'a job on the board the page links to stays on top: ' + (top || '').slice(0, 60));
  }
  // No list has the job: the search behaves as before.
  { const e = env({ results: body => body.include_domains ? [LEAD] : [BOARD], aiReply: same });
    await e.w.searchJob('application', new AbortController().signal);
    ok(e.rows().length === 2 && !/own job list/.test(e.rows().join(' ')) && /0 matching open jobs/.test(e.all()), 'nothing found in any list: results come from the web search alone');
  }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
