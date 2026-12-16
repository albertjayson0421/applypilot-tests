// v0.4.109: after a confirmed submission one row (job description URL, resume name, job title) is added to the user's Google Sheet.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const S = require(path.join(dir, 'sheets.js'));
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const SHEET = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEFG/edit?gid=77#gid=77';
const JD = 'Senior Software Engineer at Acme\nhttps://jobs.example.com/jobs/42\nWe build things. ' + 'x'.repeat(300);
const FORM = `<main><form><label for="a">First name</label><input id="a" required value="Jane">
<div><label for="rf">Resume</label><input type="file" id="rf" accept=".pdf"><span class="shown"></span></div>
<button type="submit">Submit application</button></form></main>`;
async function panel({ sheet, google = {}, jd = JD } = {}) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd, settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'Jane CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' }, ...(sheet ? { sheet } : {}) };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42', title: 'Apply - Acme' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  site.document.addEventListener('change', e => { if (e.target.type === 'file') e.target.nextElementSibling.textContent = e.target.files[0]?.name || ''; });
  site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { e.preventDefault(); setTimeout(() => { site.document.body.innerHTML = '<main><h1>Thank you for applying!</h1><p>We have received your application.</p></main>'; }, 300); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  const seen = { auth: [], calls: [], appended: [] };
  w.fetch = async (url, opt = {}) => {
    url = String(url);
    if (url.startsWith('https://sheets.googleapis.com/')) {
      seen.calls.push({ url, auth: opt.headers?.Authorization });
      const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
      if (google.fail) return reply(google.fail, { error: { message: 'nope' } });
      if (url.includes(':append')) { seen.appended.push(...JSON.parse(opt.body).values); return reply(200, {}); }
      if (url.includes('/values/')) return reply(200, google.hasHeader ? { values: [S.SHEET_HEADER] } : {});
      return reply(200, { spreadsheetId: 'x', sheets: [{ properties: { sheetId: 0, title: 'First' } }, { properties: { sheetId: 77, title: "Jane's jobs" } }] });
    }
    const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'x' }))) } }] }) };
  };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    identity: { getRedirectURL: () => 'https://abcdefgh.chromiumapp.org/', launchWebAuthFlow: async o => { seen.auth.push(o); if (!o.interactive && google.needSignIn) throw Error('User interaction required.'); return 'https://abcdefgh.chromiumapp.org/#access_token=TOK123&token_type=Bearer&expires_in=3599'; } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js', 'sheets.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const apply = async () => { $('scan').click(); await idle(); const i = [...$('fields').children].findIndex(c => /^Resume/.test(c.querySelector('strong').textContent)); if (!$('approve' + i).checked) $('approve' + i).click(); $('fill').click(); await idle(); $('submitapp').click(); await idle(); };
  return { w, $, idle, apply, seen, store, st: () => $('status').textContent };
}
(async () => {
  // Helpers.
  ok(JSON.stringify(S.sheetTarget(SHEET)) === JSON.stringify({ id: '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEFG', gid: 77 }) && S.sheetTarget('https://example.com/spreadsheets/d/abc') === null, 'Sheet URL gives the spreadsheet id and tab id; another address is refused');
  ok(JSON.stringify(S.sheetRow({ jd: JD, formUrl: 'https://f/x', resume: 'A.pdf', title: '', pageTitle: 'P' })) === JSON.stringify(['https://jobs.example.com/jobs/42', 'A.pdf', 'Senior Software Engineer at Acme']), 'row: URL and title from a scanned job description');
  ok(JSON.stringify(S.sheetRow({ jd: 'pasted text only', formUrl: 'https://f/x', resume: 'A.pdf', title: 'Tailored Title', pageTitle: 'P' })) === JSON.stringify(['https://f/x', 'A.pdf', 'Tailored Title']) && S.sheetRow({ jd: 'pasted', formUrl: 'https://f/x', resume: '', pageTitle: 'P' })[2] === 'P', 'row: pasted job description falls back to the form address and the page title');
  ok(S.sheetCell('=HYPERLINK("x")') === '\'=HYPERLINK("x")' && S.sheetCell('Plain') === 'Plain', 'a cell that starts like a formula is written as text');

  // 1. Confirmed submission writes header + row to the tab named by gid.
  let p = await panel({ sheet: { url: SHEET, clientId: 'cid.apps.googleusercontent.com', queue: [] } });
  ok(p.$('sheetUrl').value === SHEET && p.$('sheetRedirect').value === 'https://abcdefgh.chromiumapp.org/', 'Settings show the saved Sheet URL and the redirect URI');
  await p.apply();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(/^Submitted successfully/.test(p.st()) && /Row added to your Google Sheet/.test(p.st()), 'status reports the row');
  ok(JSON.stringify(p.seen.appended) === JSON.stringify([S.SHEET_HEADER, ['https://jobs.example.com/jobs/42', 'Jane CV.pdf', 'Senior Software Engineer at Acme']]), 'empty tab: header row, then URL, resume name, job title: ' + JSON.stringify(p.seen.appended));
  ok(p.seen.calls.every(c => c.auth === 'Bearer TOK123') && p.seen.calls.some(c => c.url.includes(encodeURIComponent("'Jane''s jobs'!A:C") + ':append')), 'rows go to the tab from the URL, with the Google token');
  ok(p.seen.auth.length === 1 && p.seen.auth[0].interactive === false && /prompt=none/.test(p.seen.auth[0].url) && /client_id=cid\.apps/.test(p.seen.auth[0].url) && /scope=https%3A%2F%2Fwww\.googleapis\.com%2Fauth%2Fspreadsheets/.test(p.seen.auth[0].url), 'after submit Google is asked silently, with the saved client ID');
  ok(!JSON.stringify(p.store).includes('TOK123') && !p.store.sheet.queue.length, 'the token is not stored; nothing is left waiting');

  // 2. A tab that already has a header gets only the row.
  p = await panel({ sheet: { url: SHEET, clientId: 'cid', queue: [] }, google: { hasHeader: true } });
  await p.apply();
  ok(p.seen.appended.length === 1 && p.seen.appended[0][1] === 'Jane CV.pdf', 'existing header: one row only');

  // 3. Sign-in needed: the row waits, then Connect Google sends it.
  p = await panel({ sheet: { url: SHEET, clientId: 'cid', queue: [] }, google: { needSignIn: true } });
  await p.apply();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(/^Submitted successfully/.test(p.st()) && /row not written/.test(p.st()) && /Connect Google/.test(p.st()) && !p.seen.appended.length, 'no silent access: submission still reported, row not written');
  ok(p.store.sheet.queue.length === 1 && p.store.sheet.queue[0][0] === 'https://jobs.example.com/jobs/42', 'the row is kept in storage');
  p.w.document.querySelector('[data-page=settings]').click(); p.$('sheetConnect').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  ok(p.seen.auth.at(-1).interactive === true && p.seen.appended.length === 2 && !p.store.sheet.queue.length && /Google connected/.test(p.st()), 'Connect Google signs in and sends the waiting row');

  // 4. Google error: kept. No Sheet URL: nothing is called.
  p = await panel({ sheet: { url: SHEET, clientId: 'cid', queue: [] }, google: { fail: 403 } });
  await p.apply();
  ok(/Google refused access/.test(p.st()) && p.store.sheet.queue.length === 1, 'a refused write keeps the row: ' + p.st().split('\n').pop());
  p = await panel({});
  await p.apply();
  ok(/^Submitted successfully/.test(p.st()) && !/Google/.test(p.st()) && !p.seen.calls.length && !p.seen.auth.length, 'without a Sheet URL nothing is sent to Google');
  p.$('sheetUrl').value = 'https://example.com/not-a-sheet'; p.$('sheetSave').click(); await p.idle();
  ok(/not a Google Sheet URL/.test(p.st()) && !p.store.sheet, 'a wrong address is not saved');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  ok(m.permissions.includes('identity') && m.host_permissions.includes('https://sheets.googleapis.com/*'), 'manifest has the identity permission and Sheets access');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
