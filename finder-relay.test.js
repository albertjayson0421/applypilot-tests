// v0.5.25 (Remoteli / LanceDB, 2026-12-21): the board's "Apply directly" button pointed to remoteli.io/jobs/<job>/apply, which
// passes through the board to the employer's Ashby page. Job Finder showed that board address as the application URL and did not
// search. A job board's own Apply link is no longer taken as the destination: the search runs, the employer's job list is read,
// and the board link stays in the results, said to pass through the board. The direct-link path is recorded in the report.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const TITLE = 'Senior Software Engineer, Control Plane';
const ASHBY = 'https://jobs.ashbyhq.com/lancedb/b7c432d5-1501-41e7-bed2-647bca49aec1';
function env({ pageUrl = 'https://board.example.com/jobs/senior-software-engineer-control-plane-lancedb', link, company = 'LanceDB', feed = true } = {}) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { tavily: [], status: [] };
  w.$ = id => w.document.getElementById(id); w.status = t => calls.status.push(t);
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  w.tab = async () => ({ url: pageUrl });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { gated: false, locked: false, links: [{ url: link || pageUrl + '/apply', label: 'Apply directly' }], url: pageUrl, title: TITLE + ' at ' + company + ' · Board', heading: TITLE, text: 'You will set the technical direction for the central platform that provisions customer environments.', jobs: company ? [{ title: TITLE, company }] : [] } : { title: TITLE, company, links: [] };
  w.ai = async m => JSON.stringify(JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 80, kind: 'application', reason: 'mock' })));
  w.fetch = async (u, init = {}) => {
    if (/api\.tavily\.com/.test(u)) { const body = JSON.parse(init.body); calls.tavily.push(body); return { ok: true, json: async () => ({ results: body.include_domains ? [] : [{ url: 'https://www.indeed.com/viewjob?jk=ab12cd34', title: TITLE + ' - LanceDB - Indeed', content: 'LanceDB is hiring.' }] }) }; }
    if (feed && u === 'https://api.ashbyhq.com/posting-api/job-board/lancedb') return { ok: true, json: async () => ({ jobs: [{ title: 'Account Executive', jobUrl: 'https://jobs.ashbyhq.com/lancedb/1111', location: 'Remote' }, { title: TITLE, jobUrl: ASHBY, location: 'Remote' }] }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'search.js' ? '\n;globalThis.__rep=()=>finderReport;' : ''));
  return { w, calls, rows: () => [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent), all: () => w.document.getElementById('joblinkresults').textContent };
}
const go = async e => { await e.w.searchJob('application', new AbortController().signal); return e; };
(async () => {
  { const { w } = env();
    ok(w.finderRelay('https://board.example.com/jobs/x/apply', 'https://board.example.com/jobs/x', 'LanceDB'), "a job board's own Apply link passes through the board");
    ok(!w.finderRelay('https://careers.lancedb.com/jobs/1/apply', 'https://careers.lancedb.com/jobs/1', 'LanceDB') && !w.finderRelay('https://boards.greenhouse.io/lancedb/jobs/1/apply', 'https://boards.greenhouse.io/lancedb/jobs/1', 'LanceDB'), "not on the employer's own site, not on an application system");
    ok(!w.finderRelay('https://jobs.ashbyhq.com/lancedb/1/application', 'https://board.example.com/jobs/x', 'LanceDB') && !w.finderRelay('https://board.example.com/jobs/x/apply', 'https://board.example.com/jobs/x', ''), 'a link to another site is not one; with no company known nothing is assumed');
  }
  { const e = await go(env()); const r = e.rows(), rep = e.w.__rep();
    console.log(r[0]?.slice(0, 170));
    ok(!e.calls.status.some(t => /Direct link found/.test(t)) && e.calls.tavily.length > 0, "the board's Apply link is not shown as the application URL; the search runs");
    ok(r[0].includes(ASHBY), "the employer's own application page (from its job list) is ranked first");
    const relay = rep.results.find(x => /board\.example\.com\/.*\/apply/.test(x.url));
    ok(relay && relay.passesThroughBoard && relay.score <= 70 && /passes through the board/.test(relay.reason) && relay.rank > 1, "the board's link stays in the results, said to pass through the board: " + relay?.score);
    ok(rep.log.some(l => /passes through board\.example\.com first/.test(l)), 'the diagnostics and the report say why the search ran');
  }
  { const e = await go(env({ feed: false })); const rep = e.w.__rep();
    ok(e.rows().length > 0 && rep.results.some(x => x.passesThroughBoard), "employer list unreadable: results still come, the board's link among them");
  }
  { const e = await go(env({ pageUrl: 'https://careers.lancedb.com/jobs/control-plane-1' })); const rep = e.w.__rep();
    ok(e.calls.status.some(t => /Direct link found/.test(t)) && !e.calls.tavily.length && /careers\.lancedb\.com\/jobs\/control-plane-1\/apply/.test(e.all()), "on the employer's own site the Apply link is still shown at once, without a search");
    ok(rep.direct === 'https://careers.lancedb.com/jobs/control-plane-1/apply' && rep.results.length === 1 && rep.log.length === 1 && rep.job.company === 'LanceDB' && rep.final === true, 'the report records the direct link that was shown');
  }
  { const e = await go(env({ link: 'https://forms.gle/AbCdEf123' }));
    ok(e.calls.status.some(t => /Direct link found/.test(t)) && !e.calls.tavily.length, 'a form on another site is still shown at once');
  }
  if (bad) { console.log(bad + ' FAILED'); process.exit(1); } console.log('All finder-relay checks passed');
})();
