// v0.4.116: a resume import that the site is still processing (popup with a progress bar, as on Workable) is waited for.
// While it runs nothing else is filled; if it does not finish within a minute the fill stops and says so.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
const together = require('./lib/cases');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
// Structure of the Workable application form and its import popup (report 2026-12-17).
const MENU = `<div aria-label="Scroll progress" aria-valuemax="1" aria-valuenow="1" role="progressbar"></div><form novalidate><div><div><button type="button" id="ibtn">Import resume from</button></div></div><div id="menu" hidden><button type="button" id="local">Upload from computer</button></div>
<div id="far"><div><input type="file" style="display: none;" accept=".pdf"><span class="shown"></span></div></div>
<div class="box"><div class="FormLabel">First Name *</div><input id="fn" required type="text"></div>
<div class="box"><div class="FormLabel">Resume *</div><input type="file" id="rf" accept=".pdf"><span class="shown"></span></div>
<button type="submit">Submit application</button></form>`;
const POPUP = `<dialog open role="dialog" aria-modal="true" id="pop"><div><h2>Processing your resume</h2><div><div aria-live="polite" aria-valuenow="95" aria-valuemin="0" aria-valuemax="100" role="progressbar"></div></div><h3><strong>95% completed</strong></h3></div></dialog>`;
async function panel(FORM, wire) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Albert', resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'My CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  const seen = { pickers: 0, own: 0 };
  // A click that reaches a file input without being cancelled opens the computer's file dialog in a real browser.
  site.document.addEventListener('click', e => { if (e.target.type === 'file' && !e.defaultPrevented) seen.pickers++; });
  site.document.addEventListener('change', e => { if (e.target.type === 'file') { if (e.target.id === 'rf') seen.own++; } });
  site.document.addEventListener('submit', e => e.preventDefault());
  wire(site.document);
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'Albert' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const idx = re => [...$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  const note = i => $('answer' + i).closest('.field').querySelector('.note').textContent;
  return { w, site, d: site.document, $, idle, idx, note, seen, st: () => $('status').textContent };
}
// The site shows its popup when the import input gets a file, and closes it (showing the file as attached) after `ms`; never when ms is 0.
const wire = ms => d => {
  d.getElementById('ibtn').addEventListener('click', () => { d.getElementById('menu').hidden = false; });
  d.getElementById('local').addEventListener('click', () => d.querySelector('#far input').click());
  d.addEventListener('change', e => {
    if (e.target.type !== 'file' || e.target.id === 'rf') return;
    d.body.insertAdjacentHTML('beforeend', POPUP);
    if (ms) setTimeout(() => { d.getElementById('pop').remove(); d.querySelector('#rf + .shown').textContent = e.target.files[0].name; }, ms);
  });
};
async function go(ms) {
  const p = await panel(MENU, wire(ms));
  p.$('scan').click(); await p.idle();
  const im = p.idx(/^Resume import/), re = p.idx(/^Resume \*/), fn = p.idx(/^First Name/);
  { const a = p.$('answer' + fn); a.value = 'Albert'; a.dispatchEvent(new p.w.Event('input', { bubbles: true })); a.dispatchEvent(new p.w.Event('change', { bubbles: true })); }
  for (const i of [im, re, fn]) if (!p.$('approve' + i).checked) p.$('approve' + i).click();
  const t = Date.now(); p.$('fill').click(); await wait(4000);
  const early = p.d.getElementById('fn').value;
  for (let i = 0; i < 1600 && !p.$('spinner').hidden; i++) await wait(50);
  console.log('status:', p.st().replace(/\n/g, ' | '), ((Date.now() - t) / 1000).toFixed(0) + 's');
  return { p, im, re, fn, early, took: Date.now() - t };
}
(async () => {
  const bad = await together([
    // 1. The popup stands still at 95% for a while, then the site finishes.
    async (ok) => {
      const r = await go(7000);
      ok(r.early === '', 'nothing is typed into the form while the popup is open');
      ok(r.took >= 7000, 'the fill waits for the popup to close');
      ok(r.p.note(r.im) === 'Filled successfully', 'the import is reported as filled: ' + r.p.note(r.im));
      ok(r.p.d.getElementById('fn').value === 'Albert', 'the other answers are filled after the import');
    },
    // 2. The popup never closes.
    async (ok) => {
      const r = await go(0);
      ok(r.took >= 55000 && r.took < 75000, 'the fill waits about a minute, not for ever: ' + Math.round(r.took / 1000) + 's');
      ok(/still processing the resume import/.test(r.p.note(r.im)), 'the import card says the site is still processing: ' + r.p.note(r.im));
      ok(r.p.d.getElementById('fn').value === '', 'nothing is filled under the popup');
      ok(r.p.seen.own === 0, 'the resume is not uploaded a second time');
      ok(r.p.$('approve' + r.fn).checked && /not filled yet/.test(r.p.st()), 'the other answers stay approved for the next fill');
    },
  ]);
  process.exit(bad ? 1 : 0);
})();
