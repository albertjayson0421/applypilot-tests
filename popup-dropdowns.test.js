// v0.5.43: dropdowns that open a popup, from real libraries (Radix Popover + cmdk as in shadcn/ui, Radix Select, react-select, Headless UI,
// MUI Select, a MUI dialog behind a plain button), in one form that stands on the page, in a Radix or MUI dialog, or in a hand-made popup that
// closes on Escape. Scan form must not close the form or leave a popup open, and must read every option; the fill must put each answer into its
// own dropdown (not through the fading popup of the one before); an answer can be changed afterwards; the problem report keeps no answer.
const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { fn } = require('./lib/page'); const build = require('./widgets/build');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const Q = { relocate: ['Are you willing to relocate?', ['Yes', 'No'], 'No', 'Yes'], visa: ['Do you need visa sponsorship?', ['Yes', 'No'], 'Yes', 'No'], role: ['Preferred role title *', ['Lead Developer', 'Senior Developer', 'QA Engineer'], 'Senior Developer', 'QA Engineer'],
  level: ['English level', ['Basic', 'Fluent', 'Native'], 'Fluent', 'Native'], country: ['Country of residence', ['Malaysia', 'Philippines', 'Singapore'], 'Philippines', 'Malaysia'], notice: ['Notice period', ['None', '2 weeks', '1 month'], '2 weeks', '1 month'],
  setup: ['Work setup', ['Remote', 'Hybrid'], 'Hybrid', 'Remote'], team: ['Which team fits you best?', ['Platform', 'Mobile'], 'Mobile', 'Platform'], team2: ['Which second team fits you?', ['Platform', 'Mobile'], 'Platform', 'Mobile'] };
const ALL = Object.keys(Q), HOSTS = { page: ALL, mui: ALL, custom: ALL, bare: ALL, radix: ['relocate', 'visa', 'role', 'level', 'country', 'notice'] }; // MUI popups cannot be clicked inside a Radix dialog, by a person either
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  await build();
  const root = __dirname, only = process.argv[2];
  const server = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-pd-')), args: ['--no-first-run', '--host-resolver-rules=MAP jobs.example.test 127.0.0.1', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    // Real Chrome only: a * that nobody can see does not make a dropdown required; one that is shown does. On a plain http:// page, too.
    if (!only) {
      const p = await b.newPage(); await p.goto('http://jobs.example.test:' + server.address().port + '/widgets/pages/popups.html', { waitUntil: 'networkidle0' }); const star = (n, s) => `<div class="f"><label>${n} <span ${s}>*</span></label><div><button type="button" aria-haspopup="listbox" aria-expanded="false">Select</button></div></div>`;
      await p.setContent('<form>' + star('Team', 'style="display:none"') + star('Office', '') + '</form>');
      const r = await p.evaluate('(' + fn('shadowDom') + ')();(' + fn('scanPage') + ')()').catch((e) => ({ fields: [], url: e.message })), of = (q) => r.fields.find((f) => f.question.startsWith(q));
      ok(of('Team')?.required === false && of('Office')?.required === true, 'a hidden * does not make a dropdown required: ' + r.fields.map((f) => f.question + ' ' + f.required).join(', '));
      ok(!(await p.evaluate(() => isSecureContext)) && r.fields.length === 2, 'a page without https is scanned as well: ' + (r.fields.length || r.url)); await p.close();
    }
    await Promise.all(Object.entries(HOSTS).filter(([h]) => !only || h === only).map(async ([host, keys]) => {
      const t0 = Date.now(), lines = [], check = (c, n) => lines.push([c, host + ': ' + n]);
      try {
        const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 1000, height: 1000 });
        const c = await p.createCDPSession(); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
        await p.goto(`${base}/widgets/pages/popups.html?host=${host}&only=${keys.map((k) => (k === 'setup' ? 'muiselect' : k)).join(',')}`, { waitUntil: 'networkidle0' });
        const { frameTree } = await c.send('Page.getFrameTree'), { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'applypilot-lab' });
        const ev = async (x) => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 400)); return r.result.value; };
        await p.focus('#full'); await p.keyboard.type('Ana Cruz');
        await ev('(' + fn('shadowDom') + ')();window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');window.__copy=(' + fn('snapshotForm') + ');1');
        const state = () => p.evaluate(() => labState());
        const popups = () => p.evaluate(() => [...document.querySelectorAll('.pop,[role=listbox],.MuiPopover-root,.MuiDialog-root')].filter((x) => x.getClientRects().length && !x.querySelector('form') && x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((x) => (x.getAttribute('role') || x.className).slice(0, 40)));
        const line = (r) => r.fields.map((f) => `${f.question}[${f.type}:${f.options.map((o) => o.label).join('/')}]${f.existing ? '=' + f.existingValue : ''}`).join(' | ');
        const wrong = (s, n) => keys.filter((k) => s[k] !== (n ? Q[k][n] : '')).map((k) => k + '=' + JSON.stringify(s[k]) + ' instead of ' + JSON.stringify(n ? Q[k][n] : ''));
        const items = (r, n, more) => keys.map((k, i) => { const f = r.fields.find((x) => x.question === Q[k][0]); return { id: f?.id || 'missing', value: Q[k][n], type: 'combobox', i, question: Q[k][0], options: f?.options || [], manual: !!f?.manual, recoverable: true, nth: 0, of: 1, ...more }; });
        const unfilled = (res) => res.map((x, i) => (x === 'Filled' ? '' : keys[i] + ': ' + x)).filter(Boolean).join('; ');

        const s1 = await ev('__scan()'), s2 = await ev('__scan()'); let left = await popups(), st = await state();
        check(st.formOpen && st.name === 'Ana Cruz' && !wrong(st).length, 'Scan form leaves the form open, with its text and without choosing anything ' + wrong(st).join(', '));
        check(!left.length, 'Scan form leaves no popup open ' + left.join(','));
        const lost = keys.filter((k) => { const f = s1.fields.find((x) => x.question === Q[k][0]); return !f || JSON.stringify(f.options.map((o) => o.label)) !== JSON.stringify(Q[k][1]); });
        check(!lost.length, 'every dropdown is found with its question and all its options ' + (lost.length ? lost.join(', ') + ' · ' + line(s1) : ''));
        check(line(s1) === line(s2), 'a second scan at once finds the same ' + (line(s1) === line(s2) ? '' : line(s2)));

        let res = await ev('__fill(' + JSON.stringify(items(s2, 2)) + ',location.href)'); st = await state();
        check(!unfilled(res) && !wrong(st, 2).length && st.formOpen, 'each answer is filled into its own dropdown ' + [unfilled(res), wrong(st, 2).join(', ')].filter(Boolean).join(' · '));

        const s3 = await ev('__scan()'), gone = keys.filter((k) => { const f = s3.fields.find((x) => x.question === Q[k][0]); return !f?.existing || f.existingValue !== Q[k][2]; });
        check(!gone.length, 'after filling, a scan lists each dropdown with its answer ' + (gone.length ? gone.join(', ') + ' · ' + line(s3) : ''));
        res = await ev('__fill(' + JSON.stringify(items(s3, 3).slice(0, 1)) + ',location.href)'); st = await state();
        check(res[0] === 'Skipped existing value' && !wrong(st, 2).length, 'an answer the user did not approve to change stays (' + res[0] + ')');
        res = await ev('__fill(' + JSON.stringify(items(s3, 3, { overwrite: true })) + ',location.href)'); st = await state(); left = await popups();
        check(!unfilled(res) && !wrong(st, 3).length && st.formOpen && !left.length, 'an approved change replaces each answer ' + [unfilled(res), wrong(st, 3).join(', '), left.join(',')].filter(Boolean).join(' · '));

        // No row matches: the popup is closed the way its library allows, and the answer stays.
        const some = keys.filter((k) => ['visa', 'level', 'team'].includes(k)), none = items(s3, 3, { overwrite: true }).filter((x, i) => some.includes(keys[i])).map((x) => ({ ...x, value: 'Nowhere' }));
        res = await ev('__fill(' + JSON.stringify(none) + ',location.href)'); st = await state(); left = await popups();
        check(res.every((x) => /No unique matching|found no match/.test(x)) && !wrong(st, 3).length && st.formOpen && !left.length, 'when no row matches, the popup is closed and the answer stays ' + [res.join('; '), wrong(st, 3).join(', '), left.join(',')].filter(Boolean).join(' · '));

        const copy = await ev('__copy([],[])'), kept = await p.evaluate((h, vs) => { const d = new DOMParser().parseFromString(h, 'text/html'); d.querySelectorAll('#state,option,[role=option],label').forEach((x) => x.remove()); return vs.filter((v) => new RegExp('(?<![A-Za-z0-9])' + v + '(?![A-Za-z0-9])').test(d.body.innerHTML)); }, copy.html, ['Ana Cruz', ...keys.map((k) => Q[k][3])]);
        check(!kept.length && /Preferred role title/.test(copy.html), 'the page copy of a problem report holds the questions and no answer ' + kept.join(', '));
        await ctx.close();
      } catch (e) { check(false, 'stopped: ' + e.message); }
      for (const [c, n] of lines) ok(c, n.trim());
      console.log(`  ${host}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }));
  } finally { await b.close(); server.close(); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
