// v0.5.22: Job Finder → "Report problem" saves what the last search did (job, searches, employer job lists, ranked results) as a file,
// with profile details and API keys removed. Nothing is searched again for the report.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const PAGE = '<html><head><title>Remote Python Coding AI Trainer at Code4AI</title></head><body><main><h1>Python Coding AI Trainer</h1><a href="/job-seekers/account/register?alert=x">Apply now</a><p>At Code4AI, you will directly train frontier AI models to reason, debug, and write production-grade Python like a senior engineer.</p></main></body></html>';
(async () => {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  let blob = null, file = ''; w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { file = this.download; };
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'sk-or-SECRETKEY123', consent: true }, searchConfig: { key: 'tvly-SECRETKEY456', consent: true }, profile: { info: 'Full name: Janeth Quimby\nEmail: janeth.q@example.com' }, memory: { facts: {}, knowledge: [] } };
  const site = page(PAGE, 'https://board.example.com/remote-jobs/code4ai-python-coding-ai-trainer'); const seen = { tavily: 0, ai: 0 };
  w.fetch = async (url, opt = {}) => {
    if (/api\.tavily\.com/.test(url)) { seen.tavily++; const b = JSON.parse(opt.body); return { ok: true, json: async () => ({ results: /CodeForAI/.test(b.query) ? [{ url: 'https://codeforai.tech/apply/python-coding-ai-trainer', title: 'Python Coding AI Trainer - CodeForAI - recruiter Janeth Quimby', content: 'Apply at CodeForAI.' }] : [] }) }; }
    if (/openrouter/.test(url)) { seen.ai++; const b = JSON.parse(opt.body); return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(JSON.parse(b.messages[1].content).candidates.map(x => ({ id: x.id, similarity: 90, kind: 'application', reason: 'mock' }))) } }] }) }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ id: 1, url: 'https://board.example.com/remote-jobs/code4ai-python-coding-ai-trainer', title: 'Remote Python Coding AI Trainer at Code4AI' }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const x of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, x), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 400 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  $('finderreport').click(); await idle();
  ok(/Run a search first/.test($('status').textContent) && !blob, 'no search yet: asks to run one, saves nothing');
  $('findapplication').click(); await idle();
  const before = { ...seen };
  $('finderreport').click(); await idle();
  console.log('status:', $('status').textContent);
  ok(blob && /^applypilot-finder-report-board\.example\.com-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.json$/.test(file), 'a report file is saved: ' + file);
  const text = await new Promise(res => { const fr = new w.FileReader(); fr.onload = () => res(fr.result); fr.readAsText(blob); }), r = JSON.parse(text);
  ok(r.report === 'ApplyPilot Job Finder report' && r.version === '9.9.9' && r.search.mode === 'application' && r.search.job.title === 'Python Coding AI Trainer' && r.search.job.company === 'Code4AI', 'it names the job that was searched for');
  ok(r.search.gated === true && r.search.pageApplyLinks.some(l => /account\/register/.test(l.url)), 'it records the sign-in gate and the page\'s Apply links');
  ok(r.search.log.some(l => /also searched as "CodeForAI"/.test(l)) && r.search.log.some(l => /results$/.test(l)) && r.search.log.some(l => /Employer job lists checked/.test(l)), 'it holds the search diagnostics: ' + r.search.log.length + ' lines');
  ok(r.search.results[0]?.url === 'https://codeforai.tech/apply/python-coding-ai-trainer' && r.search.results[0].rank === 1 && typeof r.search.results[0].score === 'number' && r.search.results[0].aiChecked === true && r.search.best === r.search.results[0].url, 'it holds the ranked results with scores and reasons');
  ok(!/SECRETKEY/.test(text) && !/Janeth|Quimby|janeth\.q/.test(text) && /\[redacted\]/.test(text), 'API keys and profile details are removed');
  ok(seen.tavily === before.tavily && seen.ai === before.ai, 'nothing is searched again for the report');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
