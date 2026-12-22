// v0.5.36 (Remotavia / Banco Plata, second report, 2026-12-22): aprica.com.ng, another job board's copy of the posting, was picked as the
// best application link: the site is not on the list of job boards, so the model called it an application page and scored it 90.
// A page titled "<job> at <company> … | <other site>" on a site whose address does not hold the company name is now a job board copy,
// and a job open now on the employer's own job list comes before every copy, whatever score the model gives the copy.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const TITLE = 'System Analyst Middle+ / Senior', CO = 'Banco Plata, S.A., Institución de Banca Múltiple';
const FEED = { jobs: [{ title: 'Product Analyst Middle+ / Senior / Lead', absolute_url: 'https://plata.careers/vacancy/details?id=4757382008&gh_jid=4757382008', location: { name: 'Worldwide' } }, { title: 'System Analyst Middle+ / Senior ', absolute_url: 'https://plata.careers/vacancy/details?id=4686542008&gh_jid=4686542008', location: { name: 'Worldwide' } }, { title: 'System Analyst Junior+', absolute_url: 'https://plata.careers/vacancy/details?id=5393765008', location: { name: 'Worldwide' } }] };
function env(results) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { other: [] };
  w.$ = id => w.document.getElementById(id); w.status = () => {};
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  const url = 'https://remotavia.com/jobs/system-analyst-middle-senior-banco-plata-s-a-institucion-de-4126c';
  w.tab = async () => ({ url });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { gated: false, locked: false, links: [{ label: 'Apply on Himalayas', url: 'https://remotavia.com/api/apply-click?job=system-analyst-middle-senior-banco-plata-s-a-institucion-de-4126c' }], url, title: TITLE + ' at ' + CO + ' (Remote) | Remotavia', heading: TITLE, text: 'We are looking for System Analysts to join one of our teams.', jobs: [] } : { title: TITLE, company: CO, links: [] };
  w.ai = async m => JSON.stringify(JSON.parse(m[1].content).candidates.map(c => /aprica|ita\.am/.test(c.url) ? { id: c.id, similarity: 100, kind: 'application', reason: 'Same employer, same role' } : { id: c.id, similarity: 60, kind: 'unknown', reason: 'mock' }));
  w.fetch = async (u, init = {}) => {
    if (/api\.tavily\.com/.test(u)) { const body = JSON.parse(init.body); return { ok: true, json: async () => ({ results: body.include_domains ? [] : results }) }; }
    calls.other.push(u);
    if (u === 'https://boards-api.greenhouse.io/v1/boards/platacard/jobs') return { ok: true, json: async () => FEED };
    if (u === 'https://boards-api.greenhouse.io/v1/boards/otherbank/jobs') return { ok: true, json: async () => ({ jobs: [{ title: TITLE, absolute_url: 'https://job-boards.greenhouse.io/otherbank/jobs/1', location: { name: 'Remote' } }] }) };
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'search.js' ? '\n;globalThis.__rep=()=>finderReport;' : ''));
  return { w, calls, rows: () => [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent), all: () => w.document.getElementById('joblinkresults').textContent };
}
const R = {
  text: { url: 'https://job-boards.greenhouse.io/platacard/jobs/4757382008', title: 'Product Analyst Middle+ / Senior / Lead', content: 'Plata is a fintech. The legal entity is Banco Plata, S.A., Institución de Banca Múltiple. We are hiring a Product Analyst.' },
  bare: { url: 'https://job-boards.greenhouse.io/platacard/jobs/5113296008', title: 'Join Plata’s team', content: 'Open roles.' },
  other: { url: 'https://job-boards.greenhouse.io/otherbank/jobs/1', title: TITLE, content: 'Other Bank is hiring a System Analyst. Apply now.' },
};
(async () => {
  const COPY = { url: 'https://aprica.com.ng/jobs/344081d5-5eee-437f-8bf5-540ab9ee4606', title: TITLE + ' at ' + CO + ' (Remote) | Aprica', content: CO + ' is hiring a ' + TITLE + '. Apply now.' };
  const ITA = { url: 'https://jobs.ita.am/jobs/d99a432d-81e5-5e41-af91-19baf801f403', title: 'Business System Analyst Middle+ [Core Banking Systems] — ' + CO + ' · ITA Jobs', content: 'Apply.' };
  { const e = env([R.text, COPY, ITA]); await e.w.searchJob('application', new AbortController().signal);
    const r = e.rows(), rep = e.w.__rep(), at = (re) => rep.results.find(x => re.test(x.url));
    console.log(rep.results.slice(0, 3).map(x => x.rank + ' ' + x.score + ' ' + x.kind + ' ' + x.url).join('\n'));
    ok(/plata\.careers\/vacancy\/details\?id=4686542008/.test(r[0]) && /4686542008/.test(rep.best), 'the job on the employer list is first and is the best link, although the model scored the copy 100: ' + rep.best);
    ok(at(/aprica/)?.kind === 'listing' && /job board copy/.test(at(/aprica/).reason), 'the aprica.com.ng page is a job board copy, not an application page: ' + at(/aprica/)?.kind);
    ok(at(/ita\.am/)?.kind === 'listing', 'the ITA Jobs page ("— company · ITA Jobs") is a job board copy too');
  }
  // Without a job on the employer list, a copy is still shown, but not as the application link.
  { const e = env([COPY]); await e.w.searchJob('application', new AbortController().signal);
    const rep = e.w.__rep();
    ok(rep.results.some(x => /aprica/.test(x.url) && x.kind === 'listing') && !/aprica/.test(rep.best), 'with no employer page found, the copy is listed but is not called the application link: best=' + rep.best);
  }
  // Titles that are not copies.
  { const { w } = env([]); const C2 = (t, c) => w.finderCopyTitle(t, c);
    ok(C2(TITLE + ' at ' + CO + ' (Remote) | Aprica', CO) && C2('Analyst — ' + CO + ' · ITA Jobs', CO) && C2('Engineer at Acme Corp · Naitei', 'Acme Corp'), 'copies: company, then a separator and another site name');
    ok(!C2('Senior Engineer - Acme | Careers', 'Acme') && !C2('Engineer at Acme | Acme Careers', 'Acme') && !C2('Senior Engineer | Acme', 'Acme') && !C2('Senior Software Engineer (Python) - Shore360 | Career Page', 'Shore360') && !C2('System Analyst at ' + CO + ' | Plata', CO) && !C2('Product Analyst Middle+ / Senior / Lead', CO), "not copies: the employer's own careers page names, the company's own brand, or no company in the title");
    const sig = (url, title) => w.finderSignals({ title: TITLE, company: CO, location: '' }, { url, title, content: '' }, 'application');
    ok(sig('https://job-boards.greenhouse.io/platacard/jobs/1', TITLE + ' at ' + CO + ' | Greenhouse').kind === 'application' && !sig('https://bancoplata.example/jobs/1', TITLE + ' at ' + CO + ' | Jobs Portal').board, 'an application system or a site with the company in its address is never a copy');
  }
  console.log(bad ? bad + ' FAILED' : 'finder-copy-rank: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
