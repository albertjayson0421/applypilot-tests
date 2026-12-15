// v0.4.78: saved cover letter file, site-default Country replaced from Profile, "Date available" from Profile availability.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<main><form>
<label for="fn">First Name</label><input id="fn" required>
<div><label for="rf">Resume</label><input type="file" id="rf" accept=".pdf"><span class="shown"></span></div>
<div><label for="cf">Cover Letter</label><input type="file" id="cf" accept=".pdf,.docx"><span class="shown"></span></div>
<div><label for="both">Resume and cover letter (one file)</label><input type="file" id="both" accept=".pdf"><span class="shown"></span></div>
<div><label for="co">Country</label><select id="co" required><option value="1" selected>United States</option><option value="2">Philippines</option><option value="3">Canada</option></select></div>
<div><label for="da">Date Available</label><input id="da" type="text" placeholder="yyyy-mm-dd"></div>
<div><label for="sd">Start date of your last job</label><input id="sd" type="text" placeholder="yyyy-mm-dd"></div>
<button type="submit">Submit application</button></form></main>`;
async function panel(info, cover = true) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info, resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'My CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' }, ...(cover ? { coverAttachment: { name: 'Letter for Acme.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' } } : {}) };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  // jsdom has no DataTransfer and a read-only input.files: minimal stand-ins, plus a site script that shows the chosen file name.
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  site.document.addEventListener('change', e => { if (e.target.type === 'file') e.target.nextElementSibling.textContent = e.target.files[0]?.name || ''; });
  site.document.addEventListener('submit', e => e.preventDefault());
  const asked = [];
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; asked.push(...fs2.map(f => f.question)); return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: /date/i.test(f.question) ? '' : 'Albert', note: 'n/a' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const idx = re => [...$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  const note = i => $('answer' + i).closest('.field').querySelector('.note').textContent;
  return { w, site, d: site.document, $, idle, idx, note, store, asked, st: () => $('status').textContent };
}
const today = (() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })();
(async () => {
  // 1. Manual flow: scan, generate, approve all, fill.
  let p = await panel('Full name: Albert\nCountry: Philippines\nAvailability: Immediately');
  ok(/Cover letter saved/.test(p.$('coverFileStatus').textContent) && /Letter for Acme\.pdf/.test(p.$('coverFileDetails').textContent), 'Profile shows the saved cover letter file');
  p.$('scan').click(); await p.idle();
  const r = p.idx(/^Resume(?! and)/), c = p.idx(/^Cover Letter/), b = p.idx(/^Resume and cover/), co = p.idx(/^Country/), da = p.idx(/^Date Available/), sd = p.idx(/^Start date of your last/);
  ok(r >= 0 && c >= 0 && b >= 0 && co >= 0 && da >= 0 && sd >= 0, 'all cards found');
  ok(p.$('answer' + c).value === 'Letter for Acme.pdf' && !p.$('approve' + c).disabled && /cover letter/i.test(p.note(c)), 'cover letter card offers the saved cover letter: ' + p.note(c));
  ok(p.$('answer' + r).value === 'My CV.pdf', 'resume card still offers the resume');
  ok(!p.$('answer' + b).value && p.$('approve' + b).disabled, 'combined resume + cover letter upload gets no file');
  p.$('generate').click(); await p.idle();
  ok(p.$('answer' + co).value === '2' && /pre-selected "United States".*Philippines/.test(p.note(co)), 'Country card proposes the Profile country: ' + p.note(co));
  ok(p.$('answer' + da).value === today && /today/.test(p.note(da)), 'Date Available = today from "Availability: Immediately" (' + p.$('answer' + da).value + ')');
  ok(!p.$('answer' + sd).value || p.$('answer' + sd).value !== today, 'a past-job start date is not given today\'s date');
  ok(!p.asked.some(q => /^Date Available|^Country/.test(q)), 'neither question was sent to the AI');
  p.$('approveall').click(); await p.idle();
  ok(p.$('approve' + co).checked && p.$('approve' + c).checked, 'Approve all ticks the Country replacement and the cover letter');
  p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | ').slice(0, 300));
  ok(p.d.getElementById('co').value === '2', 'site Country changed to Philippines');
  ok(p.d.getElementById('da').value === today, 'site date filled');
  ok(p.d.getElementById('cf').files[0]?.name === 'Letter for Acme.pdf', 'cover letter file attached to the cover letter upload');
  ok(p.d.getElementById('rf').files[0]?.name === 'My CV.pdf', 'resume attached to the resume upload');
  ok(!p.d.getElementById('both').files.length, 'nothing attached to the combined upload');

  // 2. Same country as the site default, notice period in weeks, no cover letter saved.
  p = await panel('Full name: Albert\nCountry: USA\nNotice period: 2 weeks', false);
  p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
  const co2 = p.idx(/^Country/), da2 = p.idx(/^Date Available/), c2 = p.idx(/^Cover Letter/);
  ok(p.$('answer' + co2).value === '1' && !/pre-selected/.test(p.note(co2)), '"USA" equals the default "United States": nothing proposed');
  const d14 = (() => { const d = new Date(); d.setDate(d.getDate() + 14); const q = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + q(d.getMonth() + 1) + '-' + q(d.getDate()); })();
  ok(p.$('answer' + da2).value === d14, '"Notice period: 2 weeks" = today + 14 days (' + p.$('answer' + da2).value + ')');
  ok(!p.$('answer' + c2).value && p.$('approve' + c2).disabled && /save a cover letter file in Profile/.test(p.note(c2)), 'without a saved cover letter the card says how to add one');

  // 3. No availability in Profile: nothing invented.
  p = await panel('Full name: Albert');
  p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
  ok(!p.$('answer' + p.idx(/^Date Available/)).value, 'no availability in Profile: date left empty');
  ok(p.$('answer' + p.idx(/^Country/)).value === '1', 'no country in Profile: site value kept');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
