// v0.5.43: a dropdown for several answers shows each one as a small box with a cross ("Python ×"). An answer that is there already counts as
// the answer of that field: it is not asked again, and never removed by choosing the same row a second time.
const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { page, fn, scanHtml } = require('./lib/page'); const build = require('./widgets/build');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const I = '<input id="x" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-autocomplete="list" type="text" value="">', S = '<svg><path d="M0 0"></path></svg>';
const form = (frame, label = '<label for="x">Programming languages</label>') => `<form><div class="q">${label}${frame}</div><div class="q"><label for="em">Email</label><input id="em" type="email"></div></form>`;
const HELD = {
  'Base UI / shadcn': [`<div role="toolbar" data-slot="combobox-chips">${['Python', 'Go'].map((x) => `<div tabindex="-1" data-slot="combobox-chip">${x}<button type="button" tabindex="-1" data-slot="combobox-chip-remove" class="inline-flex transition-all outline-none">${S}</button></div>`).join('')}${I}</div>`, 'Python, Go'],
  'MUI': [`<div class="MuiInputBase-root"><div class="MuiChip-root MuiAutocomplete-tag" role="button" tabindex="-1"><span class="MuiChip-label">Python</span><svg class="MuiSvgIcon-root MuiChip-deleteIcon" data-testid="CancelIcon"><path></path></svg></div>${I}<div class="MuiAutocomplete-endAdornment"><button type="button" aria-label="Open">${S}</button></div></div>`, 'Python'],
  'Mantine': [`<div class="mantine-PillsInput-input"><div class="mantine-PillGroup-group"><span class="mantine-Pill-root"><span class="mantine-Pill-label">Python</span><button type="button" tabindex="-1" aria-hidden="true" class="mantine-CloseButton-root mantine-Pill-remove">${S}</button></span>${I}</div></div>`, 'Python'],
  'PrimeReact': [`<ul class="p-autocomplete-multiple-container"><li class="p-autocomplete-token"><span class="p-autocomplete-token-label">Python</span><svg class="p-icon p-autocomplete-token-icon"></svg></li><li class="p-autocomplete-input-token">${I}</li></ul>`, 'Python'],
  'vue-multiselect': [`<div class="multiselect__tags"><div class="multiselect__tags-wrap"><span class="multiselect__tag"><span>Python</span><i tabindex="1" class="multiselect__tag-icon"></i></span><span class="multiselect__tag"><span>Go</span><i tabindex="1" class="multiselect__tag-icon"></i></span></div>${I}</div>`, 'Python, Go'],
  'Angular Material': [`<div class="mat-mdc-chip-grid"><div class="mdc-evolution-chip-set__chips"><div class="mat-mdc-chip-row mat-mdc-chip"><span role="gridcell"><button type="button"><span>Python</span></button></span><span role="gridcell"><button type="button" class="mat-mdc-chip-remove" aria-label="remove Python"><i class="mat-icon material-icons">cancel</i></button></span></div>${I}</div></div>`, 'Python'],
  'Fluent UI': [`<div class="fui-TagPickerControl"><div class="fui-TagPickerGroup"><button type="button" class="fui-Tag"><span class="fui-Tag__primaryText">Python</span><span class="fui-Tag__dismissIcon">${S}</span></button></div>${I}</div>`, 'Python'],
  'ng-select': [`<div class="ng-value-container"><div class="ng-value"><span class="ng-value-icon left" aria-hidden="true">×</span><span class="ng-value-label">Python</span></div><div class="ng-input">${I}</div></div>`, 'Python'],
  'a hand-made one': [`<div class="flex flex-wrap"><span class="rounded bg-gray-100 px-2">Python <button type="button" aria-label="Remove Python">×</button></span><span class="rounded bg-gray-100 px-2">C++ <button type="button" aria-label="Remove C++">×</button></span>${I}</div>`, 'Python, C++'],
};
const EMPTY = {
  'its name beside a cross that clears it': `<div><span>Programming languages *</span><button type="button" aria-label="Remove all">${S}</button></div>${I}`,
  'a help button beside its name': `<div><span>Programming languages</span><button type="button" aria-label="Help">${S}</button></div>${I}`,
  'a message that can be closed': `<div role="alert">Please choose at least one <button type="button" aria-label="Close">×</button></div>${I}`,
  'a badge': `<span class="badge">${S}Required</span>${I}`,
  'a search icon': `<span class="icon">${S}</span>${I}`,
};
(async () => {
  // jsdom knows no positions on the page: the boxes without a name of their own are looked at in Chrome.
  for (const [n, [html, held]] of Object.entries(HELD).filter(([n]) => !/ng-select|hand-made/.test(n))) { const f = (await scanHtml(form(html))).fields.find((f) => /Programming/.test(f.question)); ok(f?.existing && f.existingValue === held, `${n}: an answer shown as a box with a cross is the answer of the field (${f?.existingValue})`); }
  for (const [n, html] of Object.entries(EMPTY)) { const f = (await scanHtml(form(html, /Programming/.test(html) ? '' : undefined))).fields.find((f) => f.type === 'combobox'); ok(f && !f.existing, `${n} is no answer (${f?.existingValue})`); }
  { const r = await scanHtml(`<form><div class="q"><label for="y">Skills</label>${HELD['a hand-made one'][0].replace('id="x"', 'id="y"')}</div><div class="q"><label for="x">Hobbies</label><div>${I}</div></div></form>`); const f = r.fields.find((f) => /Hobbies/.test(f.question)); ok(f && !f.existing, `the boxes of the field before are not this one's (${f?.existingValue})`); }
  { // The page copy of a problem report keeps none of them.
    const w = page(form(HELD['a hand-made one'][0] + '<div class="file">offer.pdf <button type="button" aria-label="Remove file">×</button></div>')), html = w.eval('(' + fn('snapshotForm') + ')')([], []).html;
    ok(!/Python|C\+\+/.test(html) && /Programming languages/.test(html) && /offer\.pdf/.test(html), 'a problem report holds the question and not the boxes ' + (html.match(/.{30}(?:Python|C\+\+).{20}/) || ''));
    for (const n of ['Base UI / shadcn', 'MUI', 'Mantine', 'PrimeReact', 'vue-multiselect', 'Angular Material', 'Fluent UI', 'ng-select']) { const h = page(form(HELD[n][0])).eval('(' + fn('snapshotForm') + ')')([], []).html; ok(!/Python/.test(h), `${n}: nor does it hold the boxes of this library ` + (h.match(/.{40}Python.{20}/) || '')); }
  }
  // The real libraries in Chrome.
  await build();
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = http.createServer((req, res) => { const p = path.join(__dirname, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(__dirname) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-ch-')), args: ['--no-first-run'] });
  try {
    const p = await b.newPage(); await p.setViewport({ width: 1000, height: 1100 }); const c = await p.createCDPSession(); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await p.goto(`http://127.0.0.1:${server.address().port}/widgets/pages/chips.html`, { waitUntil: 'networkidle0' });
    const { frameTree } = await c.send('Page.getFrameTree'), { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'applypilot-lab' });
    const ev = async (x) => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 400)); return r.result.value; };
    await ev('(' + fn('shadowDom') + ')();window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
    const state = () => p.evaluate(() => labState()), open = () => p.evaluate(() => [...document.querySelectorAll('[role=combobox][aria-expanded=true]')].length);
    { // Boxes that a site made itself, without any name for them: on the line of the input they are answers, above it they are a heading.
      const q = await b.newPage(), box = (x) => `<span style="background:#eee;padding:2px 6px">${x} <button type="button" aria-label="Remove ${x}">×</button></span>`, input = (id) => `<input id="${id}" role="combobox" aria-haspopup="listbox" aria-expanded="false" type="text">`;
      await q.setContent(`<form><label for="k">Programming languages</label><div style="display:flex;flex-wrap:wrap;gap:4px;border:1px solid #999;width:360px">${box('Python')}${box('Go')}${input('k')}</div><div><div>${box('Language 1')}</div><label for="l" style="position:absolute;left:-999px">Which language</label>${input('l')}</div><label for="x">Frameworks</label><style>.ng-value-container,.ng-value{display:flex}</style>${HELD['ng-select'][0]}</form>`);
      const r = await q.evaluate('(' + fn('shadowDom') + ')();(' + fn('scanPage') + ')()'), f = (x) => r.fields.find((y) => y.question === x);
      ok(f('Programming languages')?.existingValue === 'Python, Go' && f('Which language')?.existing === false && f('Frameworks')?.existingValue === 'Python', 'hand-made boxes (and those of ng-select) on the line of the input are answers, a heading with a cross above it is not: ' + r.fields.map((x) => x.question + '=' + x.existingValue).join(' | ')); await q.close();
    }
    const s = await ev('__scan()'), of = (r, q) => r.fields.find((f) => f.question.startsWith(q)), show = (r) => r.fields.map((f) => `${f.question}${f.existing ? '=' + f.existingValue : ''} [${f.options.map((o) => o.label).join('/')}]`).join(' | ');
    const LANG = { muiLang: 'Languages you speak', antLang: 'Languages you write', rsLang: 'Languages you read' }, TOOL = { muiTool: 'Tools you use', antTool: 'Tools you teach', rsTool: 'Tools you know' };
    ok(Object.values(LANG).every((q) => of(s, q)?.existingValue === 'English') && Object.values(TOOL).every((q) => of(s, q) && !of(s, q).existing), 'MUI, Ant Design, react-select: answered and empty ones are told apart: ' + show(s));
    ok(Object.values(TOOL).every((q) => of(s, q)?.options.length === 3) && !(await open()), 'the options of the empty ones are read, and every list is closed again');
    const items = (r, m, value, more) => Object.values(m).map((q, i) => ({ id: of(r, q)?.id || 'missing', value, type: 'combobox', i, question: q, options: of(r, q)?.options || [], recoverable: true, nth: 0, of: 1, ...more }));
    let res = await ev('__fill(' + JSON.stringify([...items(s, LANG, 'English'), ...items(s, LANG, 'French')]) + ',location.href)'), st = await state();
    ok(['muiLang', 'antLang', 'rsLang'].every((k) => String(st[k]) === 'English') && res.slice(0, 3).every((x) => x === 'Filled') && res.slice(3).every((x) => x === 'Skipped existing value'), 'an answer that is there is not removed by choosing it again, and nothing is added to it: ' + JSON.stringify(st) + ' ' + res.join('; '));
    res = await ev('__fill(' + JSON.stringify(items(s, TOOL, 'React')) + ',location.href)'); st = await state();
    ok(['muiTool', 'antTool', 'rsTool'].every((k) => String(st[k]) === 'React') && res.every((x) => x === 'Filled'), 'an empty one is filled and read back: ' + JSON.stringify(st) + ' ' + res.join('; '));
    ok(!(await open()), 'a list that stays open after a choice is closed');
    const s2 = await ev('__scan()'); ok(Object.values(TOOL).every((q) => of(s2, q)?.existingValue === 'React'), 'the next scan lists them with their answers: ' + show(s2));
  } catch (e) { ok(false, 'stopped: ' + e.message); }
  finally { await b.close(); server.close(); }
  console.log(bad ? `\n${bad} chips test(s) FAILED` : '\nAll chips tests passed'); process.exit(bad ? 1 : 0);
})();
