// v0.5.45: the language menu of a site built with real libraries (MUI, Radix, Headless UI, react-select, Ant Design, Select2, Tom Select), in
// the page header and in a form of its own in the footer, in Chrome: no card for it and never opened. The question "Preferred language" of
// the application on the same page stays, is read and can be filled.
// v0.5.46: also when the application itself stands in the page header, and between Yes / No groups of Radix (shadcn/ui). Such groups have
// their answers in a <label> beside round buttons without a text: they were not listed at all.
// v0.5.47: help between question and answers, an option that is switched off and ids that are used twice (form=help); the menu beside a list of
// countries above a form without a text box; the page of a job (form=none).
const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { fn } = require('./lib/page'); const build = require('./widgets/build');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const LIBS = ['mui', 'radix', 'headless', 'react-select', 'antd', 'select2', 'tomselect'];
const WANT = { boxes: ['First name', 'Email', 'Preferred language', 'English level'], buttons: ['Country of residence', 'Preferred language', 'Notice period'], step: ['Preferred language'], choices: ['Are you legally allowed to work in the US?', 'Preferred language', 'Will you need visa sponsorship?'], help: ['Are you an adult?', 'Will you need visa sponsorship?', 'Which plan fits you?'], none: [] };
// The answers given to the groups of round buttons, by their place in window.lab.form.
const GIVE = { 'Are you legally allowed to work in the US?': ['work', 'Yes'], 'Will you need visa sponsorship?': ['visa', 'No'], 'Are you an adult?': ['adult', 'Yes'], 'Which plan fits you?': ['plan', 'Pro'] };
const CASES = [
  ...LIBS.flatMap((menu) => ['header', 'footer'].flatMap((at) => ['1', '0'].map((name) => ({ menu, at, name, form: 'boxes' })))),
  ...LIBS.flatMap((menu) => ['buttons', 'step'].map((form) => ({ menu, at: 'header', name: '1', form }))),
  ...['mui', 'radix', 'select2', 'none'].map((menu) => ({ menu, at: 'header', name: '1', form: 'choices' })),
  ...['buttons', 'step'].map((form) => ({ menu: 'none', at: 'header', name: '1', form })),
  ...['boxes', 'buttons', 'step', 'choices'].map((form) => ({ menu: 'none', at: 'header', name: '1', form, place: 'hero' })),
  ...['mui', 'radix', 'headless', 'select2'].map((menu) => ({ menu, at: 'header', name: '1', form: 'buttons', beside: '1' })),
  ...['mui', 'radix', 'react-select', 'tomselect'].map((menu) => ({ menu, at: 'header', name: '1', form: 'none' })),
  { menu: 'radix', at: 'header', name: '1', form: 'help' }, { menu: 'none', at: 'header', name: '1', form: 'help', place: 'hero' },
];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  await build(); const dir = __dirname, only = process.argv[2] || '';
  const server = http.createServer((req, res) => { const p = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-sl-')), args: ['--no-first-run'] });
  const code = 'window.__shadow=' + fn('shadowDom') + ';window.__agent=' + fn('pageAgent') + ';1';
  const visit = async (k, fill) => {
    const p = await b.newPage(); await p.setViewport({ width: 1000, height: 900 });
    try {
      const errors = []; p.on('pageerror', (e) => errors.push(e.message));
      const go = () => p.goto(`${base}/widgets/pages/site-language.html?${new URLSearchParams(k)}`, { waitUntil: 'load', timeout: 12000 });
      // Chrome now and then does not finish loading a page (1 in some hundred): once more, before anything is checked.
      await go().catch((e) => { console.log('  loaded a second time: ' + JSON.stringify(k) + ' ' + e.message); return go(); });
      await p.waitForFunction((m) => document.querySelector('form,main,button,p') && (m === 'none' || document.querySelector('#site')?.textContent.trim() || document.querySelector('#site input')), { timeout: 10000 }, k.menu);
      await new Promise((r) => setTimeout(r, 250));
      const c = await p.createCDPSession(); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); // Radix closes its list when the window loses the focus to the tab beside it.
      const { frameTree } = await c.send('Page.getFrameTree'), { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'applypilot-lab' });
      const ev = async (x) => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 300)); return r.result.value; };
      await ev(code); const agent = (...a) => ev(`(__shadow(),__agent(${a.map((x) => JSON.stringify(x)).join(',')}))`);
      const { fields } = await agent('scan', false); let said = '';
      if (/^(?:choices|help)$/.test(k.form)) { const items = fields.filter((f) => f.type === 'radio').map((f, i) => ({ id: f.id, value: f.options.find((o) => o.label === GIVE[f.question]?.[1])?.value, type: f.type, i, question: f.question, options: f.options, manual: false, recoverable: true })); said = items.length ? (await agent('fill', items, p.url())).join() : 'no groups'; }
      if (fill) { const f = fields.find((x) => x.question === 'Preferred language'), v = f?.options.find((o) => o.label === 'German')?.value; said = v ? (await agent('fill', [{ id: f.id, value: v, type: f.type, i: 0, question: f.question, options: f.options, manual: false, recoverable: true, overwrite: true }], p.url()))[0] : 'no option German'; }
      return { fields, said, lab: await p.evaluate(() => window.lab), errors, open: await p.evaluate(() => [...document.querySelectorAll('[role=listbox],.ant-select-dropdown,.select2-dropdown')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(x).visibility !== 'hidden'; }).length) };
    } finally { await p.close(); }
  };
  try {
    const list = CASES.filter((k) => !only || Object.values(k).join(' ').includes(only)), out = [];
    const lane = async (from) => { for (let n; (n = from.shift()) != null; ) { const k = list[n], fill = k.menu !== 'none' && k.form === 'boxes' && k.name === '1' && k.at === 'header'; out[n] = await visit(k, fill).catch((e) => ({ error: e.message.split('\n')[0] })); } };
    const left = list.map((_, n) => n); await Promise.all([1, 2, 3, 4].map(() => lane(left)));
    list.forEach((k, n) => {
      const r = out[n], at = `${k.menu} in the ${k.at}${k.name === '1' ? '' : ', without a name'}, form: ${k.form}${k.place ? ', in the page header' : ''}${k.beside ? ', beside a list of countries' : ''}`;
      if (r.error || r.errors.length) return ok(false, `${at}: ${r.error || r.errors[0]}`);
      const got = r.fields.map((f) => f.question), said = r.fields.map((f) => f.question + (f.existing ? ' = ' + f.existingValue : '') + (f.options.length ? ` (${f.options.length})` : '')).join(' | ');
      ok([...got].sort().join() === [...WANT[k.form], ...(k.beside ? ['Country'] : [])].sort().join(), `${at}: only the questions of the application are listed: ${said}`);
      ok(!r.lab.opened && r.lab.language === 'English' && !r.open, `  the menu of the site is not touched (${r.lab.opened} events, ${r.lab.language}, ${r.open} lists open)`);
      if (k.form === 'none') return;
      if (k.form === 'help') {
        const groups = r.fields.map((f) => f.options.map((o) => o.label).join('/')), f = r.lab.form; ok(groups.join() === 'Yes/No,Yes/No,Basic/Pro' && r.fields[1].manual, `  each with its own answers, without the one that is switched off, and the visa question is sensitive: ${groups.join(' | ')}`);
        return ok(r.said === 'Filled,Filled,Filled' && f.adult === 'Yes' && f.visa === 'No' && f.plan === 'Pro', `  and they are filled: ${r.said}, ${f.adult}, ${f.visa}, ${f.plan}`);
      }
      const mine = r.fields.find((f) => f.question === 'Preferred language'); ok(mine?.options.length === 2, `  the options of "Preferred language" are read (${mine?.options.length})`);
      if (k.form === 'choices') { ok(r.fields.filter((f) => f.type === 'radio').every((f) => f.options.map((o) => o.label).join() === 'Yes,No'), `  the answers of the Yes / No groups are read from the labels beside the buttons: ${r.fields.map((f) => f.options.map((o) => o.label).join('/')).join(' | ')}`); return ok(r.said === 'Filled,Filled' && r.lab.form.work === 'Yes' && r.lab.form.visa === 'No', `  and they are filled: ${r.said}, ${r.lab.form.work}, ${r.lab.form.visa}`); }
      if (k.form !== 'step') ok(mine?.existingValue === 'English', `  its value is read without the arrow that Radix draws as a character (${mine?.existingValue})`);
      if (r.said) ok(r.said === 'Filled' && r.lab.form.lang === 'German', `  and an approved answer changes it: ${r.said}, ${r.lab.form.lang}`);
    });
  } finally { await b.close(); server.close(); }
  console.log(bad ? `\n${bad} site-language-lab test(s) FAILED` : '\nAll site-language-lab tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
