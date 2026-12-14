// Live platform matrix: finds a current public job on each hiring platform, opens its application form in headless
// Chrome, scans and fills it with obvious test data, and reports what failed. NEVER submits.
//   node live-matrix.js                 all platforms
//   node live-matrix.js lever,ashby     only these
//   node live-matrix.js --fixtures      also save each form as fixtures/live-<platform> (review, then commit)
// Report: reports/matrix-<date>.md and .json (reports/ is git-ignored).
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path'), os = require('os');
const { fn, scanHtml, summary } = require('./lib/page');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const get = async (u, o = {}) => { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(20000), headers: { 'user-agent': UA, accept: 'application/json, text/html, text/xml', 'content-type': 'application/json', ...(o.headers || {}) } }); if (!r.ok) throw Error('HTTP ' + r.status + ' ' + u); return r.text(); };
const json = async (u, o) => JSON.parse(await get(u, o));
const first = (list, what) => { if (!list || !list.length) throw Error('no open ' + what); return list[0]; };

// Each platform: discover() returns { url, click? } for one current posting. Companies are public boards with many openings.
const PLATFORMS = [
  { name: 'greenhouse', discover: async () => { const j = first((await json('https://boards-api.greenhouse.io/v1/boards/gitlab/jobs')).jobs, 'jobs'); return { url: `https://job-boards.greenhouse.io/embed/job_app?for=gitlab&token=${j.id}` }; } },
  { name: 'lever', discover: async () => ({ url: first(await json('https://api.lever.co/v0/postings/palantir?mode=json&limit=5'), 'postings').applyUrl }) },
  { name: 'ashby', discover: async () => ({ url: first((await json('https://api.ashbyhq.com/posting-api/job-board/linear')).jobs, 'jobs').applyUrl }) },
  { name: 'workable', discover: async () => ({ url: `https://apply.workable.com/careers/j/${first((await json('https://apply.workable.com/api/v3/accounts/careers/jobs', { method: 'POST', body: '{}' })).results, 'jobs').shortcode}/apply/` }) },
  { name: 'recruitee', discover: async () => ({ url: first((await json('https://channable.recruitee.com/api/offers/')).offers, 'offers').careers_apply_url }) },
  { name: 'smartrecruiters', discover: async () => { const p = first((await json('https://api.smartrecruiters.com/v1/companies/McDonaldsCorporation/postings?limit=5')).content, 'postings'); return { url: `https://jobs.smartrecruiters.com/oneclick-ui/company/McDonaldsCorporation/publication/${p.uuid}?dcr_ci=McDonaldsCorporation` }; } },
  { name: 'breezy', discover: async () => ({ url: first(await json('https://breezy.breezy.hr/json'), 'positions').url + '/apply' }) },
  { name: 'personio', discover: async () => ({ url: `https://personio.jobs.personio.de/job/${first((await get('https://personio.jobs.personio.de/xml')).match(/<id>(\d+)<\/id>/)?.slice(1), 'positions')}?display=en`, click: 'apply' }) },
  { name: 'jobvite', discover: async () => ({ url: 'https://jobs.jobvite.com' + first((await get('https://jobs.jobvite.com/nutanix/jobs')).match(/\/nutanix\/job\/o[A-Za-z0-9]+/), 'jobs') + '/apply' }) },
  { name: 'comeet', discover: async () => ({ url: first((await get('https://www.comeet.com/jobs/brightdata/88.007')).match(/https:\/\/www\.comeet\.com\/jobs\/brightdata\/88\.007\/[^"'\s]+\/[0-9A-F.]{4,}/), 'jobs'), click: 'apply for this job' }) },
  { name: 'teamtailor', discover: async () => ({ url: first((await get('https://career.teamtailor.com/jobs')).match(/https:\/\/career\.teamtailor\.com\/jobs\/\d+-[a-z0-9-]+/), 'jobs'), click: 'apply' }) },
  { name: 'rippling', discover: async () => ({ url: first((await json('https://ats.rippling.com/api/v2/board/rippling/jobs?page=0&pageSize=5')).items, 'jobs').url, click: 'apply' }) },
];
const NOT_COVERED = { workday: 'needs a candidate account before the form; public listings block automated requests', icims: 'usually needs a candidate account', taleo: 'needs a candidate account', successfactors: 'needs a candidate account', ukg: 'usually needs a candidate account' };

const testValue = f => {
  const q = f.question.toLowerCase();
  if (f.type === 'email') return 'applypilot.test@example.com';
  if (f.type === 'tel' || /phone|mobile/.test(q)) return '+63 912 345 6789';
  if (f.type === 'url' || /linkedin/.test(q)) return /linkedin/.test(q) ? 'https://www.linkedin.com/in/applypilot-test' : /github/.test(q) ? 'https://github.com/applypilot-test' : 'https://example.com/applypilot-test';
  if (f.type === 'number') return '5';
  if (f.type === 'textarea') return 'Automated form check by ApplyPilot (not a real application).';
  if (/e-?mail/.test(q)) return 'applypilot.test@example.com';
  if (/first|given|vorname|pr[ée]nom/.test(q)) return 'Test';
  if (/last|surname|family|nachname/.test(q)) return 'Applicant';
  if (/name/.test(q)) return 'Test Applicant';
  if (/github/.test(q)) return 'https://github.com/applypilot-test';
  if (/website|portfolio|url|link/.test(q)) return 'https://example.com/applypilot-test';
  if (/salary|compensation|rate|expect/.test(q)) return '100000';
  if (/year|experience/.test(q)) return '5';
  if (/zip|postal/.test(q)) return '1000';
  if (/country|nationality|citizenship/.test(q)) return 'Philippines';
  if (/city|location|address|where/.test(q)) return 'Manila, Philippines';
  return 'Test answer';
};
const plan = f => {
  if (f.manual) return { skip: 'manual (consent/sensitive/file)' };
  if (f.existing) return { skip: 'already has a value' };
  if (['checkbox', 'checkbox-group', 'file', 'password', 'select-multiple'].includes(f.type)) return { skip: f.type };
  if (f.datePicker || f.type === 'date') return { skip: 'date' };
  const opts = (f.options || []).filter(o => !/^(select|choose|please select|--|none)\b/i.test(o.label || ''));
  if (['select-one', 'combobox', 'radio', 'button-group'].includes(f.type) && opts.length) return { value: opts[0].value };
  if (f.type === 'combobox' && !opts.length) return { value: testValue(f) };
  return { value: testValue(f) };
};

async function openForm(page, p, res = { quality: [] }) {
    const target = await p.discover(); res.url = target.url;
    await page.goto(target.url, { waitUntil: 'networkidle2', timeout: 60000 }).catch(e => { if (!/timeout/i.test(e.message)) throw e; });
    const findForm = async () => { let best = null; for (const f of page.frames()) { const n = await f.evaluate(() => [...document.querySelectorAll('input,select,textarea,[role=combobox]')].filter(e => e.getClientRects().length && !['hidden', 'submit', 'button', 'search'].includes(e.type)).length).catch(() => 0); if (!best || n > best.n) best = { f, n }; } return best; };
    let best = null;
    for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 1000)); best = await findForm(); if (best?.n >= 3) break; }
    if ((!best || best.n < 3) && target.click) {
      let clicked = false;
      for (const f of page.frames()) { clicked = await f.evaluate(t => { const re = new RegExp('^\\s*' + t + '(\\s+(now|for this job|for this position))?\\s*$', 'i'); const x = [...document.querySelectorAll('a,button,[role=button]')].find(x => re.test(x.textContent) && x.getClientRects().length && !(x.closest('form') && [...x.closest('form').querySelectorAll('input:not([type=hidden]),textarea')].some(i => i.getClientRects().length))); if (x) { x.click(); return true; } return false; }, target.click).catch(() => false); if (clicked) break; }
      for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 1000)); best = await findForm(); if (best?.n >= 3) break; }
    }
    if (!best || !best.n) throw Error('no application form found');
    if (best.n < 3) res.quality.push('only ' + best.n + ' control(s): a pre-step (consent, login or location) is probably shown before the form');
    if (await best.f.evaluate(() => !!document.querySelector('[name^="human-"],#px-captcha,[id*=challenge-form]')).catch(() => false) || best.n < 3 && await best.f.evaluate(() => !!document.querySelector('iframe[src*=captcha],iframe[src*=challenge]')).catch(() => false)) throw Error('bot protection page shown to the headless browser; test this platform manually');
    return { fr: best.f, target };
}

async function runOne(b, p, saveFixture) {
  const res = { platform: p.name, url: '', fields: 0, attempted: 0, filled: 0, problems: [], skipped: {}, quality: [] };
  const page = await b.newPage(); await page.setUserAgent(UA); await page.setViewport({ width: 1300, height: 1000 });
  try {
    const { fr, target } = await openForm(page, p, res); res.formUrl = fr.url();
    const { executionContextId } = await fr.client.send('Page.createIsolatedWorld', { frameId: fr._id, worldName: 'applypilot-matrix' });
    const ev = async x => { const r = await fr.client.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 300)); return r.result.value; };
    await ev('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');window.__snap=(' + fn('snapshotForm') + ');1');
    const scan = await ev('__scan()'); res.fields = scan.fields.length; res.scanned = scan.fields.map(f => ({ question: f.question, type: f.type, options: (f.options || []).length, required: !!f.required, manual: !!f.manual, existing: !!f.existing }));
    const qs = scan.fields.map(f => f.question);
    const unl = qs.filter(q => /^unlabeled field$/i.test(q)).length; if (unl) res.quality.push(unl + ' unlabeled field(s)');
    const dup = [...new Set(qs.filter((q, i) => qs.indexOf(q) !== i))]; if (dup.length) res.quality.push('duplicate questions: ' + dup.join(' | '));
    const long = qs.filter(q => q.length > 250).length; if (long) res.quality.push(long + ' question(s) over 250 characters');
    const emptyOpts = scan.fields.filter(f => ['select-one', 'combobox'].includes(f.type) && !(f.options || []).length && !f.existing && !f.manual).map(f => f.question);
    if (emptyOpts.length) res.quality.push('dropdowns without options at scan: ' + emptyOpts.join(' | '));
    if (saveFixture) {
      const snap = await ev('__snap([])'); const dir = path.join(__dirname, 'fixtures', 'live-' + p.name); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'form.html'), snap.html);
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ url: snap.url, pageUrl: target.url, source: 'live matrix', captured: new Date().toISOString().slice(0, 10), truncated: snap.truncated, shadowHosts: snap.shadowHosts, note: p.name + ' platform sample' }, null, 2) + '\n');
      fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(summary((await scanHtml(snap.html, snap.url)).fields), null, 1) + '\n');
    }
    const items = [];
    scan.fields.forEach(f => { const pl = plan(f); if (pl.skip) { res.skipped[pl.skip] = (res.skipped[pl.skip] || 0) + 1; return; } items.push({ id: f.id, value: pl.value, type: f.type, i: items.length, question: f.question, options: f.options || [], manual: false, recoverable: true, datePicker: f.datePicker, dateFormat: f.dateFormat }); });
    res.attempted = items.length;
    if (items.length) {
      const out = await ev('__fill(' + JSON.stringify(items) + ',location.href)');
      out.forEach((r, j) => { if (r === 'Filled') res.filled++; else res.problems.push({ question: items[j].question, type: items[j].type, value: items[j].value, result: r }); });
    }
  } catch (e) { res.error = e.message.split('\n')[0]; }
  finally { await page.close().catch(() => {}); }
  return res;
}

module.exports = { PLATFORMS, testValue, plan, UA, openForm };
if (require.main === module) (async () => {
  const args = process.argv.slice(2); const only = (args.find(a => !a.startsWith('--')) || '').split(',').filter(Boolean);
  const list = PLATFORMS.filter(p => !only.length || only.includes(p.name));
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-mx-')), args: ['--no-first-run', ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : [])] });
  const results = [];
  try { for (const p of list) { const t = Date.now(); let r = await runOne(b, p, args.includes('--fixtures')); if (/detached|Execution context was destroyed|navigat/i.test(r.error || '')) { await new Promise(x => setTimeout(x, 3000)); r = await runOne(b, p, args.includes('--fixtures')); } r.seconds = Math.round((Date.now() - t) / 1000); results.push(r);
    console.log(`${r.error ? 'ERR ' : r.problems.length || r.quality.length ? 'WARN' : 'OK  '} ${p.name.padEnd(16)} ${r.error ? r.error : `${r.fields} fields, filled ${r.filled}/${r.attempted}` + (r.problems.length ? `, ${r.problems.length} problem(s)` : '') + (r.quality.length ? `, ${r.quality.length} scan note(s)` : '')}`);
    for (const x of r.problems) console.log(`       - ${x.question.slice(0, 70)} (${x.type}): ${x.result}`);
    for (const x of r.quality) console.log(`       ~ ${x.slice(0, 160)}`); } }
  finally { await b.close(); }
  const version = JSON.parse(fs.readFileSync(path.join(require('./ext'), 'manifest.json'), 'utf8')).version;
  const day = new Date().toISOString().slice(0, 10); fs.mkdirSync(path.join(__dirname, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'reports', `matrix-${day}.json`), JSON.stringify({ version, day, results, notCovered: NOT_COVERED }, null, 1));
  const md = [`# ApplyPilot platform matrix — v${version}, ${day}`, '', 'Test data only; nothing submitted.', '', '| Platform | Fields | Filled | Problems | Scan notes |', '|---|---|---|---|---|',
    ...results.map(r => `| ${r.platform} | ${r.error ? 'error' : r.fields} | ${r.error ? '' : r.filled + '/' + r.attempted} | ${r.error ? r.error : r.problems.map(x => `${x.question.slice(0, 50)}: ${x.result}`).join('<br>')} | ${r.quality.join('<br>')} |`),
    '', '**Not covered:** ' + Object.entries(NOT_COVERED).map(([k, v]) => `${k} (${v})`).join('; ')].join('\n');
  fs.writeFileSync(path.join(__dirname, 'reports', `matrix-${day}.md`), md + '\n');
  const ok = results.filter(r => !r.error && !r.problems.length).length;
  console.log(`\n${ok}/${results.length} platforms with no fill problems. Report: reports/matrix-${day}.md`);
  console.log('Not covered: ' + Object.keys(NOT_COVERED).join(', ') + ' (account required).');
  process.exitCode = results.some(r => r.error || r.problems.length) ? 1 : 0;
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
