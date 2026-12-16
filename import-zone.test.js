// v0.4.108: a resume-import drop zone that holds its own file input is filled without a click (no computer file dialog),
// and the form's own resume upload is still filled when an import box is on the page.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
// Structure of the Dover application form (report 2026-12-16).
const ZONE = `<form novalidate><div class="box"><div class="zone" role="button" tabindex="0" id="izone"><input accept=".pdf,.docx" multiple type="file" tabindex="-1" style="display: none;"><div><div><div>Autofill from resume</div> <div>Drag &amp; drop or upload to autofill your application.</div></div></div> <button type="button" id="ibtn"><span>Upload file</span></button></div><span class="shown"></span></div>
<div class="box"><div class="FormLabel">First Name *</div><input id="fn" name="firstName" required type="text"></div>
<div class="box"><div class="FormLabel">Resume *</div><div class="zone" role="button" tabindex="0" id="rzone"><input accept=".pdf,.docx" multiple type="file" tabindex="-1" style="display: none;"><div><div>Drag and drop file or <span>browse computer</span></div><div>(PDF or DOCX, 5 MB maximum)</div></div></div><span class="shown"></span></div>
<button type="submit">Submit application</button></form>`;
// An import that opens a menu first: the menu entry clicks a file input elsewhere on the page.
const MENU = `<form novalidate><div><div><button type="button" id="ibtn">Import resume</button></div></div><div id="menu" hidden><button type="button" id="local">Upload from computer</button></div>
<div id="far"><div><input type="file" style="display: none;" accept=".pdf"><span class="shown"></span></div></div>
<div class="box"><div class="FormLabel">First Name *</div><input id="fn" required type="text"></div>
<div id="other"><div><div class="FormLabel">Portfolio</div><input type="file" id="pf" accept=".pdf"><span class="shown"></span></div></div>
<button type="submit">Submit application</button></form>`;
async function panel(FORM, wire) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Albert', resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'My CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  const seen = { pickers: 0 };
  // A click that reaches a file input without being cancelled opens the computer's file dialog in a real browser.
  site.document.addEventListener('click', e => { if (e.target.type === 'file' && !e.defaultPrevented) seen.pickers++; });
  site.document.addEventListener('change', e => { if (e.target.type === 'file') (e.target.closest('.box') || e.target.parentElement).querySelector('.shown').textContent = e.target.files[0]?.name || ''; });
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
(async () => {
  // 1. Drop zones that open the file dialog of their own hidden input when clicked.
  let p = await panel(ZONE, d => { for (const z of d.querySelectorAll('.zone')) z.addEventListener('click', () => z.querySelector('input').click()); });
  p.$('scan').click(); await p.idle();
  const im = p.idx(/^Resume import/), re = p.idx(/^Resume \*/);
  ok(im >= 0 && re >= 0, 'scan finds the import box and the Resume upload');
  for (const i of [im, re]) if (!p.$('approve' + i).checked) p.$('approve' + i).click();
  p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(p.seen.pickers === 0, 'no computer file dialog is opened: ' + p.seen.pickers);
  ok(p.d.querySelector('#izone input,#far input').files[0]?.name === 'My CV.pdf' && p.note(im) === 'Filled successfully', 'the import box gets the resume: ' + p.note(im));
  ok(p.d.querySelector('#rzone input').files[0]?.name === 'My CV.pdf' && p.note(re) === 'Filled successfully', 'the Resume upload gets the resume too: ' + p.note(re));
  ok(!/Local import input not found/.test(p.st()), 'no "input not found" message');

  // 2. A menu entry that clicks a file input elsewhere: the dialog is cancelled and that input is used.
  p = await panel(MENU, d => {
    d.getElementById('ibtn').addEventListener('click', () => { d.getElementById('menu').hidden = false; });
    d.getElementById('local').addEventListener('click', () => d.querySelector('#far input').click());
  });
  p.$('scan').click(); await p.idle();
  const im2 = p.idx(/^Resume import/);
  ok(im2 >= 0, 'scan finds the import button');
  if (!p.$('approve' + im2).checked) p.$('approve' + im2).click();
  p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(p.seen.pickers === 0, 'the dialog from the menu entry is cancelled: ' + p.seen.pickers);
  ok(p.d.querySelector('#izone input,#far input').files[0]?.name === 'My CV.pdf' && p.note(im2) === 'Filled successfully', 'the input behind the menu entry gets the resume: ' + p.note(im2));
  ok(!p.d.getElementById('pf').files.length, 'another upload on the page is left alone');

  // 3. As on the live Dover form: after the import the site removes both upload boxes and shows "Resume: <b>name</b>" in their place.
  p = await panel(ZONE, d => d.addEventListener('change', e => { if (e.target.type !== 'file') return; const n = e.target.files[0]?.name; for (const z of [...d.querySelectorAll('.zone')]) z.outerHTML = '<div><div>Resume: <b>' + n + '</b></div></div>'; }));
  p.$('scan').click(); await p.idle();
  const im3 = p.idx(/^Resume import/), re3 = p.idx(/^Resume \*/);
  for (const i of [im3, re3]) if (!p.$('approve' + i).checked) p.$('approve' + i).click();
  p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(p.note(im3) === 'Filled successfully', 'a file name shown in bold after "Resume:" counts as attached: ' + p.note(im3));
  ok(p.note(re3) === 'Filled successfully' && p.$('answer' + re3).closest('.field').dataset.problem !== '1', 'the Resume card is filled, not a problem, when the import attached the file there: ' + p.note(re3));
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
