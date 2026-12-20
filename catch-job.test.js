// v0.5.18: Job Finder → "Catch job details from this page" reads the job title, company, location, salary, dates and job description
// from the open page (structured JobPosting data first, then headings, then the page text) and shows them. No AI, no search.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const src = fs.readFileSync(path.join(dir, 'search.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const LD = { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', name: 'Jobs Board' }, { '@type': 'JobPosting', title: 'Senior RPA Developer', hiringOrganization: { '@type': 'Organization', name: 'Acme Robotics Inc.' },
  jobLocation: [{ '@type': 'Place', address: { addressLocality: 'Makati', addressRegion: 'NCR', addressCountry: { name: 'Philippines' } } }], jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: 'Philippines' },
  employmentType: ['FULL_TIME', 'CONTRACTOR'], baseSalary: { '@type': 'MonetaryAmount', currency: 'USD', value: { '@type': 'QuantitativeValue', minValue: 4000, maxValue: 6000, unitText: 'MONTH' } },
  datePosted: '2026-12-01T08:00:00Z', validThrough: '2027-01-15', identifier: { name: 'Acme', value: 'REQ-77' }, description: '&lt;p&gt;Build bots.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;UiPath&lt;/li&gt;&lt;li&gt;Python &amp;amp; SQL&lt;/li&gt;&lt;/ul&gt;' }] };
const RICH = `<html><head><title>Senior RPA Developer - Jobs Board</title><script type="application/ld+json">${JSON.stringify(LD)}</script></head><body><main><h1>Careers</h1><p>Some page text.</p></main></body></html>`;
const PLAIN = `<html><head><title>Backend Engineer at Globex | Careers</title><meta property="og:site_name" content="Globex Careers"></head><body><main><h1>Backend Engineer</h1><p>We are hiring a full-time engineer. This role is hybrid in Cebu.</p><p>Salary: $90,000 - $110,000 per year.</p><p>You will build APIs and keep them fast.</p></main></body></html>`;
const facts = (h, url) => { const w = page(h, url); w.eval(src); return w.eval('catchJobFacts()'); };
(async () => {
  let f = facts(RICH, 'https://jobs.example.com/job/77');
  ok(f.title === 'Senior RPA Developer' && f.company === 'Acme Robotics Inc.' && f.from.title === 'structured', 'title and company come from the page\'s job data: ' + f.title + ' / ' + f.company);
  ok(f.location === 'Makati, NCR, Philippines' && f.workplace === 'Remote (Philippines)', 'location and remote: ' + f.location + ' / ' + f.workplace);
  ok(f.employmentType === 'Full-time, Contractor' && f.salary === 'USD 4,000 – 6,000 per month', 'employment type and salary: ' + f.employmentType + ' / ' + f.salary);
  ok(f.posted === '2026-12-01' && f.closes === '2027-01-15' && f.jobId === 'REQ-77', 'dates and job ID: ' + [f.posted, f.closes, f.jobId]);
  ok(f.description === 'Build bots.\n• UiPath\n• Python & SQL', 'the description is plain text with its list kept: ' + JSON.stringify(f.description));
  f = facts(PLAIN, 'https://globex.example.com/careers/backend');
  ok(f.title === 'Backend Engineer' && f.company === 'Globex' && !f.structured, 'no job data: title from the heading, company from the page title: ' + f.title + ' / ' + f.company);
  ok(f.salary === '$90,000 - $110,000 per year' && f.employmentType === 'Full-time' && f.workplace === 'Hybrid' && f.from.salary === 'text', 'salary, type and workplace read from the text: ' + [f.salary, f.employmentType, f.workplace]);
  ok(!f.description, 'no description is invented by the page reader itself');
  // The merge: a frame with job data wins; without a structured description the page text is used.
  const w0 = page('<p></p>'); w0.eval(src);
  const merged = w0.eval('caughtJob')([{ title: 'Careers', url: 'https://a.example/x', from: { title: 'page' } }, { title: 'QA Lead', company: 'Initech', structured: true, url: 'https://frame.example/y', from: { title: 'structured', company: 'structured' } }], { jd: 'QA Lead\nhttps://a.example/x\nLong text of the posting.', heading: 'QA Lead', embedded: 1 });
  ok(merged.title === 'QA Lead' && merged.company === 'Initech' && merged.url === 'https://a.example/x' && merged.description === 'Long text of the posting.' && merged.from.description === 'text', 'an embedded job board wins; the page text is the description: ' + JSON.stringify([merged.title, merged.url, merged.description]));

  // In the panel: the button shows the card; "Use as job description" fills Job context; nothing is fetched.
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane' }, memory: { facts: {}, knowledge: [] } };
  const site = page(PLAIN, 'https://globex.example.com/careers/backend'); let fetched = 0;
  w.fetch = async () => { fetched++; throw Error('no network expected'); };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ id: 1, url: 'https://globex.example.com/careers/backend', title: 'x' }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const x of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, x), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 200 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  $('catchjob').click(); await idle();
  const card = $('jobcatch').textContent;
  console.log('status:', $('status').textContent.replace(/\n/g, ' | '));
  ok(/Job title\s*Backend Engineer/.test(card) && /Company\s*Globex/.test(card) && /Salary\s*\$90,000 - \$110,000 per year/.test(card) && /You will build APIs/.test(card), 'the card shows title, company, salary and the description');
  ok(/read from the page text; check it/.test(card) && /no job data of its own/.test($('status').textContent), 'values read from the text are marked as such');
  $('catchuse').click(); await idle();
  ok($('jd').value.startsWith('Backend Engineer\nhttps://globex.example.com/careers/backend\nJob title: Backend Engineer\nCompany: Globex') && /You will build APIs/.test($('jd').value) && store.jd === $('jd').value && store.jdTitle === 'Backend Engineer', '"Use as job description" fills Job context and the job title');
  ok(fetched === 0, 'no AI or search request is made: ' + fetched);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
