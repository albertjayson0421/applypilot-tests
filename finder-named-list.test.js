// v0.5.35 (Remotavia / Banco Plata, 2026-12-21): the job was open on the employer's Greenhouse list "platacard", and the search
// returned other jobs from that list, but the list was not read: its name is unlike "Banco Plata, S.A., Institución de Banca Múltiple"
// and the titles of those results did not name the company; only their text did. A list from the search results is now also read
// when the text of that result names the company. The salary was read as "$2.99 a week", the board's own subscription price.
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
  w.ai = async m => JSON.stringify(JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 60, kind: 'unknown', reason: 'mock' })));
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
  { const e = env([R.text, R.other]); await e.w.searchJob('application', new AbortController().signal);
    const r = e.rows(), rep = e.w.__rep();
    console.log(r[0]?.slice(0, 170));
    ok(/plata\.careers\/vacancy\/details\?id=4686542008/.test(r[0]), 'the job from the employer list "platacard" is the first result');
    ok(/greenhouse: platacard\) — 3 open jobs, 1 with this title/.test(e.all()), 'the list is read because the text of its search result names the company');
    ok(!e.calls.other.some(u => /otherbank/.test(u)) && !/otherbank\/jobs\/1.*open now/.test(r.join('\n')), "a list whose result does not name the company is not read, even with the same job title");
    ok(/1 matching open job /.test(rep.log.join('\n')) && rep.best && /4686542008/.test(rep.best), 'the report names it as the best application link: ' + rep.best);
    ok(r.findIndex(x => /remotavia\.com\/api\/apply-click/.test(x)) > 0, "the board's own pass-through Apply link is below it");
  }
  { const e = env([R.bare, R.other]); await e.w.searchJob('application', new AbortController().signal);
    ok(!e.calls.other.some(u => /boards\/platacard\//.test(u)) && !/4686542008/.test(e.all()), 'a result that names the company neither in its title nor in its text does not open its list');
  }
  // Salary: a price the reader would pay is not the pay of the job.
  { const src = fs.readFileSync(path.join(dir, 'search.js'), 'utf8');
    // As in Chrome, each paragraph of the page text is on its own line.
    const facts = (body) => { const w = page('<html><head><title>' + TITLE + ' at Banco Plata | Remotavia</title></head><body><main><h1>' + TITLE + '</h1>' + body.replace(/<\/p>/g, '</p>\n') + '</main></body></html>', 'https://remotavia.com/jobs/x-1'); w.eval(src); const r = w.eval('catchJobFacts()'); w.close(); return r; };
    const promo = '<p>Pay not stated</p><p>Free preview: AI tailors your resume to this job. See it before you pay; the full pack is part of Pro, from $2.99 a week.</p><p>We are looking for System Analysts.</p>';
    ok(!facts(promo).salary, 'the subscription price of the job board is not read as the salary: ' + facts(promo).salary);
    ok(facts(promo + '<p>Compensation: $4,000 - $6,000 per month, paid in USD.</p>').salary === '$4,000 - $6,000 per month', 'the real pay further down the page is still read');
    ok(facts('<p>We offer a 401k plan and health fees covered. Salary $120k - $150k per year.</p>').salary === '$120k - $150k per year' && facts('<p>Rate: $55 an hour</p>').salary === '$55 an hour', 'pay next to words such as "plan" is read as before');
    const w = new JSDOM('', { runScripts: 'outside-only' }).window; w.eval(src);
    ok(!w.jobFactsFromText(TITLE + '\n\nPay not stated\nThe full pack is part of Pro, from $2.99 a week.\nWe are looking for System Analysts.').salary && w.jobFactsFromText(TITLE + '\n\nUpgrade for $9 a month to see more.\nPay: $30 per hour').salary === '$30 per hour', 'the same holds for a job description that was pasted in');
  }
  console.log(bad ? bad + ' FAILED' : 'finder-named-list: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
