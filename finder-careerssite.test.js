// v0.5.34 (freehire / Shore360, 2026-12-21): the job was open on the employer's own lists, but neither was read. One list is named
// "jobs360" (www.careers-page.com/jobs360), unlike the company name, and was dropped although a search result from it was titled
// "… - Shore360 | Career Page". The other is the employer's own site, shore360.careers-page.com, an address form that was not known.
// Now a list from the search results is read when the title of that result names the company, and name.careers-page.com is read
// through its job search (the markup of its job links is taken from the live page).
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const TITLE = 'React Software Developer (12-month contract) - WFH, Dayshift';
const link = (id, title, city = 'Angeles City') => '<a href="/jobs/' + id + '" class="job-title-link d-flex gap-2" data-google-analytics-click-tracker="job_details_click" data-job-id="' + id + '" data-job-title="' + title + '" data-job-post-index="6" data-job-post-page="1" data-job-city="' + city + '" data-job-country="Philippines" > <h6 class="text-brand-blue job-title">' + title + '</h6></a>';
const U1 = '9da97b54-3c59-4e57-8b5f-657c68ed42bb', U2 = '44c316f5-e3bc-44de-a9fa-4cf94fb52176';
const SITE = '<html><body>' + link(U1, TITLE) + link(U1, TITLE) + link(U2, 'AML &amp; CTF Administrator (Fixed Term, On-site Clark Office)', '') + '<a href="/open-application">Apply now</a></body></html>';
const FEED1 = { count: 3, next: 'x', results: [{ hash: '7X7W8333', position_name: 'E-commerce Development Specialist', location_display: 'Angeles City, Pampanga, Philippines' }, { hash: '63X6WX45', position_name: 'Senior Software Engineer (Python, Django, React, Typescript / Mid Shift / WFH)', location_display: 'Philippines' }] };
const FEED2 = { count: 3, next: null, results: [{ hash: '93V8YW9Y', position_name: TITLE, location_display: 'Angeles City, Pampanga, Philippines' }] };
function env({ results, site = true } = {}) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { tavily: [], other: [] };
  w.$ = id => w.document.getElementById(id); w.status = () => {};
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  const url = 'https://sc.mailermen.com/jobs/react-software-developer-12-month-contract-wfh-dayshift-shore360-p25mhc3o';
  w.tab = async () => ({ url });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { gated: false, locked: false, links: [], url, title: TITLE + ' — Shore360 · freehire', heading: TITLE, text: 'The role contributes to the design, development, testing and implementation of a new business-critical mobile application.', jobs: [] } : { title: TITLE, company: 'Shore360', links: [] };
  w.ai = async m => JSON.stringify(JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 60, kind: 'unknown', reason: 'mock' })));
  w.fetch = async (u, init = {}) => {
    if (/api\.tavily\.com/.test(u)) { const body = JSON.parse(init.body); calls.tavily.push(body); return { ok: true, json: async () => ({ results: body.include_domains ? [] : results }) }; }
    calls.other.push(u);
    if (u.startsWith('https://www.careers-page.com/api/v1.0/c/jobs360/jobs/')) return { ok: true, json: async () => (/page=1$/.test(u) ? FEED1 : FEED2) };
    if (site && u.startsWith('https://shore360.careers-page.com/')) return { ok: true, text: async () => (/search=react%20software$/.test(u) ? SITE : '<html><body>No jobs</body></html>') };
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'search.js' ? '\n;globalThis.__rep=()=>finderReport;' : ''));
  return { w, calls, rows: () => [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent), all: () => w.document.getElementById('joblinkresults').textContent };
}
const R = {
  list: { url: 'https://www.careers-page.com/jobs360/job/63X6WX45', title: 'Senior Software Engineer (Python, Django, React, Typescript / Mid Shift / WFH) - Shore360 | Career Page', content: 'Senior Software Engineer job.' },
  own: { url: 'https://shore360.careers-page.com/jobs/a33d1a1b-169c-4c0e-b31c-2845c2441e40', title: 'Full Stack Developer (Dayshift, On-Site Clark Office) | Shore360 Inc.', content: 'Full Stack Developer.' },
  other: { url: 'https://www.careers-page.com/otherco/job/AAAA1111', title: 'React Software Developer - OtherCo | Career Page', content: 'React Software Developer at OtherCo.' },
  otherSite: { url: 'https://otherco.careers-page.com/jobs/11111111-2222-3333-4444-555555555555', title: 'React Software Developer | OtherCo', content: 'React Software Developer.' },
};
(async () => {
  { const { w, calls } = env({ results: [] });
    const refs = w.finderBoardRefs(['https://shore360.careers-page.com/jobs/a33d1a1b-169c-4c0e-b31c-2845c2441e40', 'https://shore360.careers-page.com/open-application', 'https://www.careers-page.com/jobs360/job/63X6WX45'], '');
    ok(refs.length === 2 && refs.some(r => r.sys === 'careerssite' && r.slug === 'shore360' && r.known) && refs.some(r => r.sys === 'careerspage' && r.slug === 'jobs360' && r.known), 'name.careers-page.com is known as an employer site, next to careers-page.com/name');
    ok(w.finderBoardRefs([], 'Shore360 Inc.').some(r => r.sys === 'careerssite' && r.slug === 'shore360' && !r.known), 'the employer site is also guessed from the company name');
    const list = await w.finderBoardJobs({ sys: 'careerssite', slug: 'shore360', known: true }, TITLE);
    ok(list.length === 2 && list[0].title === TITLE && list[0].url === 'https://shore360.careers-page.com/jobs/' + U1 && list[0].location === 'Angeles City, Philippines', 'the job links of the site search are read, each once, with place: ' + JSON.stringify(list[0]));
    ok(list[1].title === 'AML & CTF Administrator (Fixed Term, On-site Clark Office)' && list[1].location === 'Philippines', 'a title with "&amp;" is read as "&"');
    ok(calls.other.length === 1 && calls.other[0] === 'https://shore360.careers-page.com/?search=react%20software', 'one request: the site search for the first two words of the title');
    calls.other.length = 0;
    const none = await w.finderBoardJobs({ sys: 'careerssite', slug: 'shore360', known: true }, 'Payroll Officer');
    ok(none.length === 0 && calls.other.join(' | ') === 'https://shore360.careers-page.com/?search=payroll%20officer | https://shore360.careers-page.com/?search=payroll', 'when the two words find nothing the first word is tried, and no more than that: ' + calls.other.join(' | '));
    let err = ''; try { await w.finderBoardJobs({ sys: 'careerssite', slug: 'nosuchco', known: false }, TITLE); } catch (e) { err = e.message; }
    ok(err === 'HTTP 404', 'a site that does not exist is an error for the caller, not an empty list');
  }
  // The report: both lists are in the search results; the job itself is not.
  { const e = env({ results: [R.list, R.own, R.other, R.otherSite] }); await e.w.searchJob('application', new AbortController().signal);
    const r = e.rows(), rep = e.w.__rep();
    console.log(r.slice(0, 2).map(x => x.slice(0, 150)).join('\n'));
    ok(/careers-page\.com\/(jobs360\/job\/93V8YW9Y|jobs\/9da97b54)/.test(r[0]) && /careers-page\.com\/(jobs360\/job\/93V8YW9Y|jobs\/9da97b54)/.test(r[1]) && r[0] !== r[1], 'the job on the employer list and on the employer site are the first two results');
    ok(/careerspage: jobs360\) — 3 open jobs, 1 with this title/.test(e.all()), 'the list "jobs360" is read because the title of its search result names Shore360');
    ok(/careerssite: shore360\) — 2 open jobs, 1 with this title/.test(e.all()), 'the employer site shore360.careers-page.com is read');
    ok(!e.calls.other.some(u => /otherco/.test(u)), "another employer's list and site are not read");
    ok(rep.results[0].employerList !== '' && /2 matching open jobs/.test(rep.log.join('\n')), 'the report records both as found in the employer job lists: ' + rep.log.filter(x => /Employer job lists/.test(x)));
  }
  // Without any of them in the search results, the employer site is still found from the company name.
  { const e = env({ results: [R.other] }); await e.w.searchJob('application', new AbortController().signal);
    ok(/shore360\.careers-page\.com\/jobs\/9da97b54/.test(e.rows()[0]) && /careerssite: shore360, name guessed from the company\)/.test(e.all()), 'guessed from the company name: ' + e.rows()[0]?.slice(0, 120));
    ok(!e.calls.other.some(u => /otherco|jobs360/.test(u)), 'no list of another name is read');
  }
  // The employer site cannot be read: nothing is added, the search still answers.
  { const e = env({ results: [R.own], site: false }); await e.w.searchJob('application', new AbortController().signal);
    ok(!/9da97b54/.test(e.all()) && /careerssite: shore360\) — could not be read: HTTP 404/.test(e.all()) && e.rows().length > 0, 'an unreadable site is said plainly and the search still gives results');
  }
  console.log(bad ? bad + ' FAILED' : 'finder-careerssite: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
