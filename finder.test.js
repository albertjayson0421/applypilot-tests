// Job Finder: deterministic ranking and the number of AI/search requests (no network; fetch and ai are mocked).
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = process.argv[2] ? path.dirname(process.argv[2]) : require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };

function env({ pageJob, text = 'We are hiring a Senior Backend Engineer.', links = [], results, aiReply }) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option><option value="exact">e</option><option value="rejected">r</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { ai: [], tavily: [], status: [] };
  w.$ = id => w.document.getElementById(id);
  w.status = m => calls.status.push(m);
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  w.tab = async () => ({ url: 'https://www.linkedin.com/jobs/view/123456' });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { links, url: 'https://www.linkedin.com/jobs/view/123456', title: 'Senior Backend Engineer | LinkedIn', heading: 'Senior Backend Engineer', text, jobs: pageJob ? [pageJob] : [] } : { title: 'Senior Backend Engineer', company: '', links: [] };
  w.ai = async messages => { calls.ai.push(messages); return JSON.stringify(aiReply(messages, calls.ai.length)); };
  w.fetch = async (url, init) => { const body = JSON.parse(init.body); calls.tavily.push(body); return { ok: true, json: async () => ({ results: results(body) }) }; };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8'));
  return { w, calls };
}
const job = { title: 'Senior Backend Engineer', company: 'Acme Robotics Inc.', location: 'Manila' };
const R = {
  ats: { url: 'https://boards.greenhouse.io/acmerobotics/jobs/4455667', title: 'Senior Backend Engineer - Acme Robotics', content: 'Apply for Senior Backend Engineer at Acme Robotics in Manila.' },
  employer: { url: 'https://www.acmerobotics.com/careers/senior-backend-engineer', title: 'Senior Backend Engineer | Acme Robotics Careers', content: 'Join Acme Robotics as a Senior Backend Engineer.' },
  board: { url: 'https://www.indeed.com/viewjob?jk=abc12345', title: 'Senior Backend Engineer - Acme Robotics - Indeed', content: 'Senior Backend Engineer at Acme Robotics. Apply now on Indeed.' },
  other: { url: 'https://boards.greenhouse.io/othercorp/jobs/9988776', title: 'Senior Backend Engineer - Other Corp', content: 'Other Corp is hiring a Senior Backend Engineer.' },
  list: { url: 'https://www.acmerobotics.com/careers', title: 'Careers at Acme Robotics', content: 'See all open roles at Acme Robotics.' },
  closed: { url: 'https://jobs.lever.co/acmerobotics/0a1b2c3d-1111-2222-3333-444455556666', title: 'Senior Backend Engineer - Acme Robotics', content: 'This job is no longer accepting applications.' },
  unrelatedRole: { url: 'https://boards.greenhouse.io/acmerobotics/jobs/1112223', title: 'Office Manager - Acme Robotics', content: 'Acme Robotics is hiring an Office Manager.' },
};
(async () => {
  // --- deterministic scoring ---
  { const { w } = env({ results: () => [], aiReply: () => [] });
    const s = k => w.researchScore(job, { raw: '', label: '', ...R[k] }, null, 'application');
    ok(s('ats').kind === 'application' && s('ats').score >= 70, 'application-system page for the same job scores high without AI (' + s('ats').score + ')');
    ok(s('employer').kind === 'employer posting' && s('employer').score >= 70, 'employer careers page recognised (' + s('employer').score + ')');
    ok(s('board').kind === 'listing' && s('board').score < s('ats').score && s('board').score < s('employer').score, 'job board copy is a listing and ranks below the original (' + s('board').score + ')');
    ok(s('other').score < s('ats').score - 20, 'same title at another company scores much lower (' + s('other').score + ')');
    ok(s('list').score < 55, 'careers list page is not a strong candidate (' + s('list').score + ')');
    ok(s('closed').closed && s('closed').score <= 45, 'closed posting is flagged and capped (' + s('closed').score + ')');
    ok(s('unrelatedRole').score < s('ats').score - 25, 'another role at the same company scores lower (' + s('unrelatedRole').score + ')');
    const ai = w.researchScore(job, { raw: '', label: '', ...R.board }, { similarity: 95, kind: 'application', reason: 'same job' }, 'application');
    ok(ai.kind === 'listing', 'AI cannot relabel a job board as the application page');
    const un = w.researchScore(job, { raw: '', label: '', ...R.ats }, { similarity: 5, kind: 'unrelated', reason: 'different employer' }, 'application');
    ok(un.kind === 'unrelated' && un.score <= 30, 'AI "unrelated" verdict lowers the score');
    const pg = w.researchScore(job, { url: 'https://apply.workable.com/acme-robotics/j/ABCDEF1234/', title: 'Apply now', content: '', raw: '', label: 'Apply now', fromPage: true }, null, 'application');
    ok(pg.kind === 'application' && pg.score >= 70, 'Apply link taken from the current page ranks high (' + pg.score + ')');
    ok(w.finderSlug('Acme Robotics Inc.') === 'acmerobotics' && w.finderLocation({ address: { addressLocality: 'Manila', addressCountry: 'PH' } }) === 'Manila, PH', 'company slug and structured location');
    ok(w.researchKey('https://x.com/a?gh_src=1&utm_source=2&id=3') === 'https://x.com/a?id=3', 'tracking parameters ignored when merging URLs');
  }
  // --- normal search with title and company on the page: no planning call, 3 searches, one AI check ---
  { const { w, calls } = env({ pageJob: { title: job.title, company: job.company, location: { address: { addressLocality: 'Manila' } } },
      results: body => body.include_domains ? [R.ats, R.other, R.closed] : [R.board, R.employer, R.list, R.unrelatedRole],
      aiReply: m => JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: /acmerobotics\/jobs\/4455667|acmerobotics\.com\/careers\/senior/.test(c.url) ? 95 : /othercorp|1112223/.test(c.url) ? 10 : 60, kind: /othercorp|1112223/.test(c.url) ? 'unrelated' : 'unknown', reason: 'mock' })) });
    await w.searchJob('application', new AbortController().signal);
    ok(calls.ai.length === 1, 'one AI request in a normal search (was 2 + one per 8 URLs): ' + calls.ai.length);
    ok(calls.tavily.length === 3, 'three web searches, run together: ' + calls.tavily.length);
    ok(calls.tavily.some(b => Array.isArray(b.include_domains) && b.include_domains.includes('greenhouse.io') && !b.include_raw_content), 'one search is limited to application-system sites');
    const rows = [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent);
    ok(/greenhouse\.io\/acmerobotics\/jobs\/4455667/.test(rows[0]) && /application/.test(rows[0]), 'original application page is ranked first: ' + rows[0].slice(0, 60));
    ok(rows.findIndex(r => /indeed\.com/.test(r)) > rows.findIndex(r => /acmerobotics\.com\/careers\/senior/.test(r)), 'job board copy ranks below the employer page');
    ok(/Best application candidate/.test(w.document.getElementById('joblinkresults').textContent) && !/\(so far\)/.test(w.document.getElementById('joblinkresults').textContent), 'best candidate summary shown once, final');
    const rejected = [...w.document.querySelectorAll('.finder-result')].filter(r => r.dataset.rejected === 'true').map(r => r.textContent).join(' ');
    ok(/othercorp/.test(rejected) && /1112223/.test(rejected), 'other company and other role are marked lower relevance');
    const sent = JSON.stringify(calls.ai[0]); ok(sent.length < 12000, 'AI check request is small (' + sent.length + ' chars)');
  }
  // --- company missing on the page: one planning call, then the same pipeline ---
  { const { w, calls } = env({ results: body => body.include_domains ? [R.ats] : [R.board],
      aiReply: (m, n) => n === 1 ? { title: job.title, company: 'Acme Robotics', location: 'Manila', employmentType: 'Full-time', queries: ['acme robotics senior backend engineer careers'] } : JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 90, kind: 'unknown', reason: 'mock' })) });
    await w.searchJob('application', new AbortController().signal);
    ok(calls.ai.length === 2, 'company unknown: one job-reading request plus one check: ' + calls.ai.length);
    ok(calls.tavily.some(b => /Acme Robotics/.test(b.query)), 'company read by AI is used in the searches');
  }
  // --- AI failure: ranking still shown from evidence ---
  { const { w, calls } = env({ pageJob: { title: job.title, company: job.company }, results: body => body.include_domains ? [R.ats] : [R.board], aiReply: () => { throw Error('provider down'); } });
    await w.searchJob('application', new AbortController().signal);
    const rows = [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent);
    ok(rows.length === 2 && /greenhouse/.test(rows[0]) && /not AI-checked/.test(rows[0]), 'AI unavailable: evidence-based ranking is still shown');
    ok(calls.status.some(s => /Search complete/.test(s)), 'search completes');
  }
  // --- description mode stays on the current site ---
  { const { w, calls } = env({ pageJob: { title: job.title, company: job.company }, results: () => [{ url: 'https://www.linkedin.com/jobs/view/999999', title: 'Senior Backend Engineer - Acme Robotics', content: 'desc' }, R.ats], aiReply: m => JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 80, kind: 'listing', reason: 'mock' })) });
    await w.searchJob('description', new AbortController().signal);
    ok(calls.tavily.every(b => b.include_domains.length === 1 && b.include_domains[0] === 'www.linkedin.com'), 'description search is limited to the current site');
    ok(w.document.querySelectorAll('.finder-result').length === 1, 'results from other sites are dropped in description mode');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
