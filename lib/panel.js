// The real panel (panel.html with its scripts) beside a small page, for tests: AI replies come from `reply(model, fields)`.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('../ext'); const { page } = require('./page');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const URL1 = 'https://jobs.example.com/apply/42';
// Chrome hands a page script copies of its arguments, and the panel a copy of its result.
const copy = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const answer = (fields, value) => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fields.map((f) => ({ id: f.id, value: typeof value === 'function' ? value(f) : value }))) } }] }) });
async function panel(FORM, { reply, settings = {}, info = 'First name: Jane\nEmail: jane.doe@example.com', onClick } = {}) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; const asked = []; w.confirm = (m) => { asked.push(m); return true; };
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'big/model', fallbackModel: 'small/model', key: 'k', consent: true, ...settings }, profile: { info, resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, URL1), calls = [];
  site.document.addEventListener('click', (e) => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); onClick?.(site); } });
  site.document.addEventListener('submit', (e) => e.preventDefault());
  w.fetch = async (u, opt) => { const b = JSON.parse(opt.body), fields = JSON.parse(b.messages[1].content).fields || []; calls.push({ model: b.model, fields, body: opt.body }); return (reply && reply(b.model, fields)) || answer(fields, 'x'); };
  w.chrome = { storage: { local: { get: async (k) => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async (o) => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ id: 1, url: URL1 }], create: async () => {}, onUpdated: { addListener: () => {} }, onActivated: { addListener: () => {} } },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: copy(await site.eval('(' + func.toString() + ')')(...copy(args))) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', (e) => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = (id) => w.document.getElementById(id), idle = async () => { await wait(80); for (let i = 0; i < 800 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('jd').value = 'Some JD'; $('scan').click(); await idle();
  const card = (re) => [...$('fields').children].findIndex((c) => re.test(c.querySelector('strong').textContent));
  return { w, $, idle, asked, calls, site, d: site.document, card, note: (re) => $('fields').children[card(re)]?.querySelector('.note')?.textContent || '', st: () => $('status').textContent };
}
module.exports = { panel, answer, wait, URL1 };
