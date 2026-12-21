// v0.5.23 (RemJobs / GUS Education PH, 2026-12-21): the web search returned the employer's job list on careers-page.com but not
// the job itself, the company was read as "Gus Education Ph (Quezon City, Philippines)", the sentence search used two glued
// lines of a benefits list, and the board kept its Apply link locked. The careers-page.com job list is now read, the place is
// taken off the company name, the sentence search takes prose only, and a locked Apply link is said plainly.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const TITLE = 'Web Designer / Wordpress Developer';
const TEXT = 'Transportation, Internet, Clothing, Laundry & Rice AllowancesWORK FROM HOME. We are looking for a designer who will build and maintain the websites of our schools across the group. HMO Coverage, Life Insurance, Paid Leaves, Rice Subsidy, Laundry Allowance and more';
const FEED = { count: 3, next: null, results: [{ hash: 'W395484W', position_name: 'Accounts Assistant', location_display: 'Quezon City, Metro Manila, Philippines' }, { hash: 'RY747476', position_name: 'Webmaster', location_display: 'Quezon City, Metro Manila, Philippines' }, { hash: '7X78RR4X', position_name: TITLE, location_display: 'Quezon City, Metro Manila, Philippines' }] };
function env({ locked = true, feedOk = true } = {}) {
  const dom = new JSDOM('<input id="findertitle"><input id="findercompany"><input id="finderfilter"><select id="finderview"><option value="all">a</option></select><div id="joblinkresults"></div>', { runScripts: 'outside-only', url: 'https://example.org/' });
  const w = dom.window, calls = { tavily: [], other: [] };
  w.$ = id => w.document.getElementById(id); w.status = () => {};
  w.chrome = { storage: { local: { get: async () => ({ settings: { consent: true }, searchConfig: { key: 'k', consent: true } }) } }, tabs: { create() {} } };
  const url = 'https://board.example.com/job/gus-education-ph/web-designer-wordpress-developer-23d4';
  w.tab = async () => ({ url });
  w.run = async (t, f) => f.name === 'scanPublicJob' ? { gated: false, locked, links: [], url, title: TITLE + ' at Gus Education Ph (Quezon City, Philippines) · RemJobs', heading: TITLE, text: TEXT, jobs: [] } : { title: TITLE, company: '', links: [] };
  w.ai = async m => JSON.stringify(JSON.parse(m[1].content).candidates.map(c => ({ id: c.id, similarity: 60, kind: 'unknown', reason: 'mock' })));
  w.fetch = async (u, init = {}) => {
    if (/api\.tavily\.com/.test(u)) { const body = JSON.parse(init.body); calls.tavily.push(body); return { ok: true, json: async () => ({ results: body.include_domains ? [] : [{ url: 'https://www.careers-page.com/gus-education-ph', title: 'GUS Education PH - Careers', content: 'Open jobs at Gus Education Ph.' }, { url: 'https://www.careers-page.com/gus-education-ph/job/RY747476', title: 'Webmaster - Gus Education Ph', content: 'Webmaster job.' }] }) }; }
    calls.other.push(u);
    if (feedOk && u.startsWith('https://www.careers-page.com/api/v1.0/c/gus-education-ph/jobs/')) return { ok: true, json: async () => FEED };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  w.AbortSignal = AbortSignal; w.AbortController = AbortController; w.performance = performance;
  for (const f of ['joblinks.js', 'search.js']) w.eval(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'search.js' ? '\n;globalThis.__rep=()=>finderReport;' : ''));
  return { w, calls, rows: () => [...w.document.querySelectorAll('.finder-result')].map(r => r.textContent), all: () => w.document.getElementById('joblinkresults').textContent };
}
(async () => {
  { const { w } = env();
    const cp = w.finderCompanyPlace('Gus Education Ph (Quezon City, Philippines)');
    ok(cp.company === 'Gus Education Ph' && cp.place === 'Quezon City, Philippines', 'the place in brackets is taken off the company name');
    ok(w.finderCompanyPlace('Acme (Remote)').company === 'Acme' && w.finderCompanyPlace('Acme (YC W21)').company === 'Acme (YC W21)' && w.finderCompanyPlace('Foo (Bar, Inc.)').company === 'Foo (Bar, Inc.)' && w.finderCompanyPlace('Plain Co').place === '', 'brackets that are not a place stay in the name');
    const refs = w.finderBoardRefs(['https://www.careers-page.com/gus-education-ph', 'https://www.careers-page.com/gus-education-ph/job/RY747476'], '');
    ok(refs.length === 1 && refs[0].sys === 'careerspage' && refs[0].slug === 'gus-education-ph' && refs[0].known, 'a careers-page.com address names the employer job list');
    ok(w.finderBoardRefs([], 'Gus Education Ph').some(r => r.sys === 'careerspage' && r.slug === 'gus-education-ph' && !r.known), 'the list is also guessed from the company name');
    const list = await w.finderBoardJobs({ sys: 'careerspage', slug: 'gus-education-ph', known: true }, TITLE);
    ok(list.length === 3 && list[2].url === 'https://www.careers-page.com/gus-education-ph/job/7X78RR4X' && /Quezon City/.test(list[2].location), 'the job list is read and each job gets its own address');
    const ph = w.finderPhrase(TEXT);
    ok(/^We are looking for a designer/.test(ph) && !/Allowances|WORK FROM HOME|HMO/.test(ph), 'the sentence search takes prose, not a glued benefits list: ' + ph);
    ok(w.finderPhrase('Transportation, Internet, Clothing, Laundry & Rice AllowancesWORK FROM HOME') === '', 'nothing is searched when the text holds no sentence');
  }
  { const e = env(); await e.w.searchJob('application', new AbortController().signal);
    const r = e.rows(), rep = e.w.__rep();
    console.log(r[0]?.slice(0, 160));
    ok(rep.job.company === 'Gus Education Ph' && rep.job.location === 'Quezon City, Philippines', 'the search uses the clean company name and the place: ' + rep.job.company + ' · ' + rep.job.location);
    ok(e.calls.tavily.every(b => !/\(/.test(b.query)), 'no query carries the bracketed place');
    ok(/careers-page\.com\/gus-education-ph\/job\/7X78RR4X/.test(r[0]), 'the exact job page from the employer list is ranked first');
    ok(/careerspage: gus-education-ph\) — 3 open jobs, 1 with this title/.test(e.all()), 'the diagnostics name the list that was read');
    ok(/keeps the application link locked/.test(e.all()) && rep.locked === true, 'the results say the Apply link is locked on this site');
  }
  { const e = env({ locked: false, feedOk: false }); await e.w.searchJob('application', new AbortController().signal);
    ok(!/7X78RR4X/.test(e.all()) && !/link locked/.test(e.all()) && e.rows().length > 0, 'an unreadable list adds nothing and the search still gives results; no locked notice without a locked link');
  }
  // The page reader: text of neighbouring blocks is not glued, and a "Get the apply link" button is seen as a locked link.
  { const dom = new JSDOM('<main><h1>' + TITLE + '</h1><ul><li>Rice Allowances</li><li>WORK FROM HOME</li></ul><button>Get the apply link</button></main>', { runScripts: 'outside-only', url: 'https://board.example.com/job/1' });
    dom.window.eval(fs.readFileSync(path.join(dir, 'search.js'), 'utf8').split('\n')[0]);
    const p = dom.window.eval('scanPublicJob()');
    ok(/Rice Allowances WORK FROM HOME/.test(p.text) && p.locked === true && p.gated === false, 'page text keeps block boundaries; locked link detected');
    const d2 = new JSDOM('<main><h1>x</h1><a href="https://jobs.example.org/apply/1">Apply now</a></main>', { runScripts: 'outside-only', url: 'https://board.example.com/job/1' });
    d2.window.eval(fs.readFileSync(path.join(dir, 'search.js'), 'utf8').split('\n')[0]);
    ok(d2.window.eval('scanPublicJob()').locked === false, 'an ordinary Apply link is not a locked link');
  }
  if (bad) { console.log(bad + ' FAILED'); process.exit(1); } console.log('All finder-careerspage checks passed');
})();
