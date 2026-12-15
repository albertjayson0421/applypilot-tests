// v0.4.79: a dropdown whose option list is still loading on the site when the fill starts (BambooHR Country:
// the list comes from a separate request). The fill waits for the options instead of failing at once,
// says so when they never arrive, fills Country before the fields that depend on it, and reads more
// Profile wordings for "Date available".
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const dd = (id, label) => `<div class="MuiFormControl-root"><div class="labelWrapper"><label for="${id}-s">${label}<span aria-hidden="true"> *</span></label></div><div class="root"><div class="fab-Select"><div><div class="fab-SelectToggle__container"><button id="${id}" data-menu="${id}-menu" aria-expanded="false" aria-haspopup="listbox" aria-label="${label} –Select–" class="fab-SelectToggle" type="button"><div class="fab-SelectToggle__placeholder">–Select–</div></button></div></div><select aria-hidden="true" id="${id}-s" required tabindex="-1" data-ap-hidden><option value=""></option></select></div></div></div>`;
const FORM = `<main><form>
<div class="row"><div class="MuiFormControl-root"><label for="city">City</label><input id="city" required></div>${dd('st', 'State')}</div>
${dd('co', 'Country')}
<div><label for="da">Date Available</label><input id="da" type="text" placeholder="yyyy-mm-dd"></div>
<button type="submit">Submit application</button></form>
<div id="st-menu" style="display: none"><div role="listbox" aria-label="State"></div></div>
<div id="co-menu" style="display: none"><div role="listbox" aria-label="Country"></div></div></main>`;
// Site behaviour: a real click (detail 1) toggles the menu; options render from a list that may arrive later.
function behave(site) {
  const d = site.document, lists = { st: [], co: [] }, order = [];
  const draw = id => { const lb = d.querySelector('#' + id + '-menu [role=listbox]'); lb.replaceChildren(...lists[id].map(t => { const o = d.createElement('div'); o.setAttribute('role', 'option'); o.setAttribute('aria-selected', 'false'); o.textContent = t; return o; })); };
  d.addEventListener('click', e => {
    const b = e.target.closest('button.fab-SelectToggle');
    if (b) { if (!e.detail) return; const m = d.getElementById(b.id + '-menu'), open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); m.style.display = open ? 'flex' : 'none'; return; }
    const o = e.target.closest('[role=option]'); if (!o) return;
    const id = o.closest('[id$=-menu]').id.replace('-menu', ''), btn = d.getElementById(id), label = btn.getAttribute('aria-label').replace(/ [^ ]+$/, '');
    btn.firstElementChild.className = 'fab-SelectToggle__content'; btn.firstElementChild.textContent = o.textContent; btn.setAttribute('aria-label', label + ' ' + o.textContent);
    btn.setAttribute('aria-expanded', 'false'); d.getElementById(id + '-menu').style.display = 'none'; order.push(id + '=' + o.textContent);
  });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') for (const b of d.querySelectorAll('button.fab-SelectToggle')) { b.setAttribute('aria-expanded', 'false'); d.getElementById(b.id + '-menu').style.display = 'none'; } });
  d.addEventListener('submit', e => e.preventDefault());
  return { load: (id, items) => { lists[id] = items; draw(id); }, order };
}
async function panel(info) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info, resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  const b = behave(site); const asked = [];
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; asked.push(...fs2.map(f => f.question)); return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: /^Country/.test(f.question) ? 'Philippines' : /^State/.test(f.question) ? 'Pampanga' : /date/i.test(f.question) ? '' : 'Porac', note: 'n/a' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 900 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const idx = re => [...$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  const note = i => $('answer' + i).closest('.field').querySelector('.note').textContent;
  return { w, site, d: site.document, $, idle, idx, note, b, asked, st: () => $('status').textContent };
}
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); const q = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + q(d.getMonth() + 1) + '-' + q(d.getDate()); };
const COUNTRIES = ['United States', 'Canada', 'Philippines', 'Poland'];
(async () => {
  // 1. Country list arrives 2.5 s after the fill starts; State list stays empty (it depends on Country).
  let p = await panel('Full name: Albert\nAvailable to start: Immediately.');
  p.$('scan').click(); await p.idle();
  const st = p.idx(/^State/), co = p.idx(/^Country/), da = p.idx(/^Date Available/);
  ok(st >= 0 && co >= 0 && st < co, 'State card comes before Country card, as on the site');
  p.$('generate').click(); await p.idle();
  ok(p.$('answer' + co).value === 'Philippines' && p.$('answer' + st).value === 'Pampanga', 'drafts present');
  ok(p.$('answer' + da).value === day(0), '"Available to start: Immediately." gives today (' + p.$('answer' + da).value + ')');
  ok(!p.asked.some(q => /^Date Available/.test(q)), 'the date was not sent to the AI');
  p.$('approveall').click(); await p.idle();
  setTimeout(() => p.b.load('co', COUNTRIES), 2500);
  p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | ').slice(0, 300));
  ok(p.d.getElementById('co').textContent.trim() === 'Philippines', 'Country selected once its list had loaded');
  ok(/Filled successfully/.test(p.note(co)), 'Country card reports Filled: ' + p.note(co));
  ok(/no options yet/i.test(p.note(st)), 'State (list never loads) says the options are not there yet: ' + p.note(st));
  ok(p.d.getElementById('st').getAttribute('aria-expanded') === 'false' && p.d.getElementById('co').getAttribute('aria-expanded') === 'false', 'no menu left open');

  // 2. Both lists present: Country is filled before State even though State comes first on the page.
  p = await panel('Full name: Albert\nNotice period: one month\nStart date: 1 month');
  p.b.load('co', COUNTRIES); p.b.load('st', ['Bulacan', 'Pampanga', 'Tarlac']);
  p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
  ok(p.$('answer' + p.idx(/^Date Available/)).value === day(30), 'two Profile lines that agree ("one month", "1 month") give today + 30 days');
  p.$('approveall').click(); await p.idle(); p.$('fill').click(); await p.idle();
  ok(p.b.order.join() === 'co=Philippines,st=Pampanga', 'Country filled before State (' + p.b.order.join() + ')');

  // 3. Profile lines that disagree: nothing proposed.
  p = await panel('Full name: Albert\nNotice period: 2 weeks\nAvailability: Immediately');
  p.$('scan').click(); await p.idle(); p.$('generate').click(); await p.idle();
  ok(!p.$('answer' + p.idx(/^Date Available/)).value, 'conflicting availability lines: date left empty');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
