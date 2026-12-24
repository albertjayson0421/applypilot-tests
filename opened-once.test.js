// v0.5.43: a dropdown that must be opened to read its options is opened by Scan form only, not again while answers are generated, filled or
// checked. One question whose request fails does not lose the answers of the other questions sent with it.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FORM = `<form><div class="f"><label>Which team fits you?</label><div><button type="button" id="t" aria-haspopup="dialog" aria-expanded="false" aria-controls="pop">Select an option</button></div></div>
<label for="a">City</label><input id="a"><label for="b">Your main project in one line</label><input id="b"><label for="c">Why this team, in one line?</label><input id="c"><label for="d">A hard bug in one line</label><input id="d"></form>`;
async function panel(reply) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window; w.Element.prototype.scrollIntoView = () => {};
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'City: Porac', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'), tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' }, d = site.document; let opens = 0; const asked = [];
  const t = d.getElementById('t'), shut = () => { d.getElementById('pop')?.remove(); t.setAttribute('aria-expanded', 'false'); };
  t.addEventListener('click', () => { if (d.getElementById('pop')) return shut(); opens++; const p = d.createElement('div'); p.id = 'pop'; p.setAttribute('role', 'dialog'); p.innerHTML = '<div role="listbox"><div role="option">Core</div><div role="option">Web</div></div>'; p.querySelectorAll('[role=option]').forEach((o) => o.addEventListener('click', () => { t.textContent = o.textContent; shut(); })); d.body.append(p); t.setAttribute('aria-expanded', 'true'); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; asked.push(fs2.map((f) => f.question)); return reply(fs2); };
  w.chrome = { storage: { local: { get: async (k) => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async (o) => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } }, permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', (e) => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = (id) => w.document.getElementById(id), idle = async () => { await wait(80); for (let i = 0; i < 900 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('scan').click(); await idle();
  return { w, d, $, idle, opens: () => opens, asked, val: (q) => w.eval('answers')[w.eval('fields').findIndex((f) => q.test(f.question))] || {}, st: () => $('status').textContent };
}
const say = (list) => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: typeof list === 'string' ? list : JSON.stringify(list) } }] }) });
(async () => {
  await Promise.all([(async () => {
    const p = await panel((fs2) => say(fs2.map((f) => ({ id: f.id, value: f.options?.length ? 'Web' : 'Some text' }))));
    ok(p.opens() === 1 && p.w.eval('fields').some((f) => /team fits/.test(f.question) && f.options.length === 2), 'Scan form opens the dropdown once and reads its options: ' + p.opens());
    p.$('generate').click(); await p.idle(); ok(p.opens() === 1, 'Generate answers does not open it: ' + p.opens());
    p.$('approveall').click(); await wait(100); p.$('fill').click(); await p.idle();
    ok(p.d.getElementById('t').textContent === 'Web' && p.opens() === 2, 'the fill opens it once, to choose: ' + p.d.getElementById('t').textContent + ', ' + p.opens());
    ok(!p.d.getElementById('pop'), 'and it is closed');
  })(), (async () => {
    // The batch comes back broken, so each question is asked alone; the one about the project is refused by the provider.
    const p = await panel((fs2) => (fs2.length > 1 ? say('Sorry, here is no list') : /project/.test(fs2[0].question) ? { ok: false, status: 400, statusText: 'Bad Request', json: async () => ({ error: { message: 'content refused' } }) } : say([{ id: fs2[0].id, value: 'Good answer' }])));
    p.$('generate').click(); await p.idle();
    console.log('  asked:', JSON.stringify(p.asked.map((x) => x.length)), '| status:', p.st().replace(/\n/g, ' ').slice(0, 160));
    ok(p.asked[0].length === 4, 'four questions are sent together: ' + p.asked[0].length);
    ok(p.val(/Why this team/).value === 'Good answer' && p.val(/hard bug/).value === 'Good answer', 'the other questions of the batch have their answers');
    ok(!p.val(/main project/).value && /400: content refused/i.test(p.val(/main project/).note || ''), 'the refused question says what went wrong: ' + p.val(/main project/).note);
  })()]);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
