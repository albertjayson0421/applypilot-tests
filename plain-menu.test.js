// v0.5.50: dropdowns that a site builds as a plain menu behind a button or link, with the real libraries: Comeet's own markup (AngularJS,
// ui-bootstrap, Bootstrap 3), Bootstrap 3, 4 and 5, react-bootstrap, Radix (shadcn/ui), Headless UI, MUI. Nothing in the page says that the rows
// are choices, so the questions were listed without options and not filled. Menus that ask nothing (Share, Actions, a navigation, a file menu)
// must stay out, and a button without a type must not send the form.
//   node plain-menu.test.js [library]
const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { fn } = require('./lib/page'); const build = require('./widgets/build');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const AUTH = 'Are you legally authorized to work in the US? *', NOTICE = 'Notice period', ROWS = ['Immediately', '2 weeks', '1 month'];
// Comeet's rows can carry an explanation under their name.
const LIBS = { comeet: { rows: ['Immediately You can start next Monday', '2 weeks The usual case', '1 month'] }, bs3: {}, bs4: {}, bs5: { more: ['Skills'] }, 'react-bootstrap': {}, radix: {}, headless: {}, mui: {} };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  await build();
  const root = __dirname, only = process.argv[2];
  const server = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-pm-')), args: ['--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  try {
    await Promise.all(Object.entries(LIBS).filter(([l]) => !only || l === only).map(async ([lib, { rows = ROWS, more = [] }]) => {
      const lines = [], check = (c, n) => lines.push([c, lib + ': ' + n]), t0 = Date.now();
      try {
        const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 1000, height: 1000 });
        const c = await p.createCDPSession(); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
        await p.goto(`${base}/widgets/pages/menus.html?lib=${lib}`, { waitUntil: 'networkidle0' });
        const { frameTree } = await c.send('Page.getFrameTree'), { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'applypilot-lab' });
        const ev = async (x) => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 400)); return r.result.value; };
        await p.focus('#name'); await p.keyboard.type('Ana Cruz');
        await ev('(' + fn('shadowDom') + ')();window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');window.__copy=(' + fn('snapshotForm') + ');1');
        const state = () => p.evaluate(() => labState()), url = p.url();
        const open = () => p.evaluate(() => [...document.querySelectorAll('.dropdown-menu,.pop,[role=menu],[aria-expanded=true]')].filter((x) => x.getClientRects().length && x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((x) => (x.getAttribute('role') || x.className).slice(0, 40)));
        const line = (r) => r.fields.map((f) => `${f.question}[${f.type}:${f.options.map((o) => o.label).join('/')}]${f.required ? '!' : ''}${f.existing ? '=' + f.existingValue : ''}`).join(' | ');
        const field = (r, q) => r.fields.find((f) => f.question === q), opts = (f) => JSON.stringify((f?.options || []).map((o) => o.label));
        const items = (r, a, n, extra) => [[AUTH, a], [NOTICE, n]].filter(([, v]) => v).map(([q, value], i) => { const f = field(r, q); return { id: f?.id || 'missing', value, type: 'combobox', i, question: q, options: f?.options || [], manual: !!f?.manual, recoverable: true, nth: 0, of: 1, ...extra }; });
        const same = (st, a, n) => st.auth === a && st.notice === n && !st.did && !st.submits && p.url() === url;

        const s1 = await ev('__scan()'), s2 = await ev('__scan()'); let st = await state(), left = await open();
        check(field(s1, AUTH)?.required && opts(field(s1, AUTH)) === '["Yes","No"]' && opts(field(s1, NOTICE)) === JSON.stringify(rows) && !field(s1, NOTICE).required, 'both questions are listed with their mark and all their options: ' + line(s1));
        const names = s1.fields.map((f) => f.question), extra = names.filter((q) => !['Full name', AUTH, NOTICE, ...more].includes(q));
        check(!extra.length && new Set(names).size === names.length && more.every((q) => !field(s1, q)?.options.length), 'menus that ask nothing are no questions ' + extra.join(', '));
        check(line(s1) === line(s2) && same(st, '', '') && !left.length, 'scanning twice finds the same, chooses nothing and leaves no menu open ' + JSON.stringify([st, left]) + (line(s1) === line(s2) ? '' : ' ' + line(s2)));

        let t = Date.now(), res = await ev('__fill(' + JSON.stringify(items(s2, 'No', '2 weeks')) + ',location.href)'); t = Date.now() - t; st = await state(); left = await open();
        check(res.join() === 'Filled,Filled' && same(st, 'No', '2 weeks') && !left.length, 'both are filled, no menu stays open and the form is not sent: ' + JSON.stringify([res, st, left]));
        check(t < 8000, 'filling two dropdowns takes ' + (t / 1000).toFixed(1) + ' s');
        const s3 = await ev('__scan()');
        check(field(s3, AUTH)?.existingValue === 'No' && field(s3, NOTICE)?.existingValue === rows[1] && field(s3, AUTH).existing && field(s3, NOTICE).existing && s3.fields.length === s1.fields.length, 'the next scan reads what was chosen: ' + line(s3));
        const copy = await ev('__copy([],[])'), kept = await p.evaluate((h) => {
          const d = new DOMParser().parseFromString(h, 'text/html'), out = [];
          for (const x of d.querySelectorAll('.dropdown,.field')) for (const y of x.querySelectorAll('button,a,[role=button]')) if (!y.closest('.dropdown-menu,[role=menu]') && /\b(?:No|2 weeks)\b/.test(y.textContent)) out.push('the button says ' + y.textContent.trim());
          for (const x of d.querySelectorAll('.dropdown-menu .active,.dropdown-menu [aria-current],.dropdown-menu .tick')) out.push('marked: ' + x.outerHTML.slice(0, 90));
          return out;
        }, copy.html);
        check(!kept.length && copy.html.includes('Notice period') && (!/comeet|bs/.test(lib) || /<(?:a|button|div)[^>]*>\s*2 weeks\s*</.test(copy.html)), 'a problem report shows the rows, not which one was chosen ' + kept.join(' ; '));

        res = await ev('__fill(' + JSON.stringify(items(s3, 'Yes', '')) + ',location.href)'); st = await state();
        check(res[0] === 'Skipped existing value' && same(st, 'No', '2 weeks'), 'an answer the user did not approve to change stays (' + res[0] + ')');
        res = await ev('__fill(' + JSON.stringify(items(s3, 'Yes', '1 month', { overwrite: true })) + ',location.href)'); st = await state(); left = await open();
        check(res.join() === 'Filled,Filled' && same(st, 'Yes', '1 month') && !left.length, 'an approved change replaces both: ' + JSON.stringify([res, st, left]));
        res = await ev('__fill(' + JSON.stringify(items(s3, 'Maybe', '', { overwrite: true })) + ',location.href)'); st = await state(); left = await open();
        check(/No unique matching|found no match/.test(res[0]) && same(st, 'Yes', '1 month') && !left.length, 'without a matching row the menu is closed and the answer stays: ' + JSON.stringify([res, left]));
        await ctx.close();
      } catch (e) { check(false, 'stopped: ' + e.message); }
      for (const [c, n] of lines) ok(c, n.trim());
      console.log(`  ${lib}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }));
  } finally { await b.close(); server.close(); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
