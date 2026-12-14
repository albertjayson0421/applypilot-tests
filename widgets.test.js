// Widget lab: real UI libraries (Select2, Chosen, Tom Select, Choices.js, flatpickr, MUI, Ant Design, react-datepicker)
// served locally and driven in headless Chrome with the real scanPage/fillPage (isolated world, like the extension).
// Checks that each control is detected with the right question, filled, and that the LIBRARY's own state changed.
const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { fn } = require('./lib/page'); const build = require('./widgets/build');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const CASES = {
  'jquery-plugins': [
    { q: /^Country \(Select2\)/, value: 'Philippines', state: s => s.s2 === 'PH' && s.s2shown === 'Philippines', name: 'Select2 single select' },
    { q: /^Notice period/, value: '2 weeks', state: s => s.s2b === '2 weeks', name: 'Select2 with placeholder' },
    { q: /^Seniority \(Chosen\)/, value: 'Senior', state: s => s.ch === 'Senior' && s.chshown === 'Senior', name: 'Chosen single select (display updated)' },
  ],
  vanilla: [
    { q: /^Country \(Tom Select\)/, value: 'Philippines', state: s => s.ts === 'PH', name: 'Tom Select' },
    { q: /^Seniority \(Choices\)/, value: 'Senior', state: s => s.cj === 'Senior' && s.cjshown === 'Senior', name: 'Choices.js (display updated)' },
    { q: /^Available from/, value: '2026-01-15', state: s => s.fp === '2026-01-15', name: 'flatpickr date (picker state, not just text)' },
    { q: /^Date of birth/, value: '1990-05-20', state: s => s.fp2 === '1990-05-20', name: 'flatpickr with alt input' },
  ],
  mui: [
    { q: /^First name/, value: 'Test', state: s => s.first === 'Test', name: 'MUI TextField' },
    { q: /^Seniority/, value: 'Senior', state: s => s.seniority === 'Senior', name: 'MUI Select' },
    { q: /^Country of residence/, value: 'Philippines', state: s => s.country === 'Philippines', name: 'MUI Autocomplete' },
    { q: /^Open to remote work/, value: 'Yes', state: s => s.remote === 'yes', name: 'MUI RadioGroup' },
  ],
  antd: [
    { q: /^First name/, value: 'Test', state: s => s.first === 'Test', name: 'Ant Design Input' },
    { q: /^Seniority/, value: 'Senior', state: s => s.seniority === 'Senior', name: 'Ant Design Select' },
    { q: /^Country/, value: 'Philippines', state: s => s.country === 'Philippines', name: 'Ant Design Select (searchable)' },
    { q: /^Available from/, value: '2026-01-15', state: s => s.start === '2026-01-15', name: 'Ant Design DatePicker' },
  ],
  datepicker: [
    { q: /^Available from/, value: '2026-01-15', state: s => s.start === '2026-01-15', name: 'react-datepicker' },
  ],
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.map': 'application/json' };
(async () => {
  await build();
  const root = __dirname;
  const server = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-w-')), args: ['--no-first-run'] });
  const only = process.argv[2];
  try {
    for (const [pageName, cases] of Object.entries(CASES)) {
      if (only && !pageName.includes(only)) continue;
      const p = await b.newPage(); await p.setViewport({ width: 1000, height: 900 });
      const errors = []; p.on('pageerror', e => errors.push(e.message));
      await p.goto(`${base}/widgets/pages/${pageName}.html`, { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      if (errors.length) console.log(`  ${pageName} page errors:`, errors.slice(0, 2));
      const c = await p.createCDPSession(); const { frameTree } = await c.send('Page.getFrameTree');
      const { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'applypilot-lab' });
      const ev = async x => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 300)); return r.result.value; };
      await ev('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
      const scan = await ev('__scan()');
      console.log(`  ${pageName}: ` + scan.fields.map(f => `${f.question} [${f.type}${f.options.length ? ' ' + f.options.length : ''}${f.datePicker ? ' date:' + f.dateFormat : ''}${f.existing ? ' existing' : ''}]`).join(' | '));
      for (const k of cases) {
        const f = scan.fields.find(x => k.q.test(x.question));
        if (!f) { ok(false, `${k.name}: question detected`); continue; }
        const opt = (f.options || []).find(o => String(o.label).trim().toLowerCase() === k.value.toLowerCase());
        const item = { id: f.id, value: opt ? opt.value : k.value, type: f.type, i: 0, question: f.question, options: f.options || [], manual: false, recoverable: true, datePicker: f.datePicker, dateFormat: f.dateFormat };
        let res; try { res = (await ev('__fill(' + JSON.stringify([item]) + ',location.href)'))[0]; } catch (e) { res = 'threw ' + e.message; }
        await new Promise(r => setTimeout(r, 300));
        const st = await p.evaluate(() => window.labState());
        ok(res === 'Filled' && k.state(st), `${k.name}: ${res}; state ${JSON.stringify(st)}`);
      }
      await p.close();
    }
  } finally { await b.close(); server.close(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
