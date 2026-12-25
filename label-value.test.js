// v0.5.49: the name of a question does not depend on what is chosen beside it. Zoho Recruit shows the chosen salutation in an element whose class
// contains "Label" ("Mr." in <span class="lyteDropdownLabel">), next to the box for the first name: the scan took "Mr." for the label of that box,
// fell back to the name its component carries and lost the *. "First Name *" became "First Name" while the form was filled.
const { fn, page } = require('./lib/page'); const puppeteer = require('puppeteer-core'), fs = require('fs'), os = require('os'), path = require('path');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const scan = async (html) => { const w = page('<body><form>' + html + '<button type="submit">Send</button></form></body>', 'https://jobs.example.com/apply'); w.eval('(' + fn('shadowDom') + ')()'); return (await w.eval('(' + fn('pageAgent') + ')')('scan', true)).fields; };
// A dropdown of divs that shows its value the way Zoho does.
const drop = (v, cls = 'ddLabel') => `<div role="combobox" aria-haspopup="listbox" aria-expanded="false" tabindex="0"><span class="${v ? cls : 'ddPlaceholder'}">${v || '-None-'}</span></div>`;
const deep = (html, n) => '<div>'.repeat(n) + html + '</div>'.repeat(n);
const label = (t, star = true) => `<label class="lbl"><span>${t}</span>${star ? ' <span class="must" aria-hidden="true">*</span>' : ''}</label>`;
// name: [html for a chosen value ("" = nothing chosen yet), the expected names of the boxes]. "!" in front: required.
const CASES = {
  'web components, a dropdown and a box in one row (Zoho)': [(v) => `<div class="row">${label('First Name')}<div class="field"><x-pick label="Salutation"><div>${drop(v)}</div></x-pick><x-text label="First Name"><div><input name="n"></div></x-text></div></div>`, ['Salutation', '!First Name *']],
  'the same without web components': [(v) => `<div class="row">${label('First Name')}<div class="field">${drop(v)}<div><input name="n"></div></div></div>`, [null, '!First Name *']],
  'the value stands directly before the box': [(v) => `<div class="row">${label('Phone')}<div class="field"><div role="combobox" aria-haspopup="listbox" tabindex="0">${v || 'Mrs.'}</div><div><input name="p"></div></div></div>`, ['*', '!Phone *']],
  'a button in front of the box': [(v) => `<div class="row">${label('Phone')}<div class="field"><button type="button"><span class="country-label">${v || '+63'}</span></button><div><input name="p"></div></div></div>`, ['!Phone *']],
  'a dropdown by itself': [(v) => `<div class="row">${label('Title')}<div class="field">${drop(v)}</div></div>`, ['!Title *']],
  'chosen chips in front of the box': [(v) => `<div class="row">${label('Skills')}<div class="field">${v ? `<div class="chip"><span class="chip-label">${v}</span></div><div class="x"><span class="MuiChip-label">SQL</span></div>` : ''}<div><input name="s"></div></div></div>`, ['!Skills *']],
  'a component whose box is far below its label (Zoho: City)': [(v) => `<div class="row">${label('City')}<div class="field"><x-text label="City">${deep(`<input name="c" value="${v}">`, 9)}</x-text></div></div>`, ['!City *']],
  'a component with a second box of its own (Zoho: Mobile)': [(v) => `<div class="row">${label('Mobile')}<div class="field"><x-phone label="Mobile"><div>${drop(v ? '(+63)' : '(+60)')}<div role="listbox"><input name="q" style="display:none"><div role="option">Malaysia</div></div></div><div><input name="m"></div></x-phone></div></div>`, ['*', '!Mobile *']],
  'two components of one name, one of them required': [(v) => `<div class="row">${label('Company')}<x-text label="Company"><div><input name="c1" value="${v}"></div></x-text></div><div class="row">${label('Company', false)}<x-text label="Company"><div><input name="c2"></div></x-text></div>`, ['!Company *', 'Company']],
  'the labels of both stand together': [() => `<div class="head">${label('Company')}${label('Company', false)}</div><div class="cells"><x-text label="Company"><div><input name="c1"></div></x-text><x-text label="Company"><div><input name="c2"></div></x-text></div>`, ['Company (1 of 2)', 'Company (2 of 2)']],
  'a component without a label on the page': [(v) => `<div class="row"><x-text label="Nickname"><div><input name="n" value="${v}"></div></x-text></div>`, ['Nickname']],
  'the label stands inside the component': [(v) => `<div class="row"><x-text label="E-mail">${label('E-mail')}${deep(`<input name="e" value="${v}">`, 8)}</x-text></div>`, ['!E-mail *']],
  // As before.
  'a button that opens the part with the box': [() => '<section><button type="button"><span class="acc-label">Cover letter text</span></button><div><textarea></textarea></div></section>', ['Cover letter text']],
  'an upload named by its button': [() => '<div class="up"><button type="button"><span class="btn-label">Upload your resume</span></button><input type="file" name="f"></div>', ['Upload your resume']],
  'a class that only sounds like a chip': [() => '<div class="row"><span class="percentage-label">Percentage of remote work</span><div><input name="r"></div></div>', ['Percentage of remote work']],
};
const STYLE = '<style>.row{margin:12px 0}.lbl{display:block}.field{display:flex;gap:6px}[role=listbox]{display:none}</style>';
const chrome = async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-lv-')), args: ['--no-first-run'] });
  const p = await b.newPage(); await p.goto('about:blank');
  return { scan: async (html) => { await p.setContent('<!doctype html>' + STYLE + '<h1>Apply for this job</h1><form>' + html + '<button type="submit">Send</button></form>'); return (await p.evaluate('(' + fn('shadowDom') + ')();(' + fn('pageAgent') + ')("scan",true)')).fields; }, close: () => b.close() };
};
(async () => {
  const c = await chrome();
  try {
    for (const [where, read] of [['jsdom', scan], ['Chrome', c.scan]])
      for (const [name, [html, want]] of Object.entries(CASES))
        for (const v of ['', 'Mr.']) {
          const f = await read(html(v)), got = f.map((x) => (x.required ? '!' : '') + x.question);
          // null: the name of that control is not the point here; "*": the control may or may not be listed.
          const rest = want.includes('*') ? got.slice(-1) : got, need = want.filter((x) => x !== '*');
          // jsdom has no layout: it cannot tell a button beside the box from a heading above it.
          if (where === 'jsdom' && name === 'a button in front of the box') continue;
          ok(rest.length === need.length && need.every((x, i) => x === null || x === rest[i]) && !got.some((x) => /Mrs?\.|None|\+6/.test(x)), `${where} · ${name}, ${v ? 'chosen' : 'empty'}: ${got.join(' | ')}`);
        }
  } finally { await c.close(); }
  // The row of the live form, before and after a salutation is chosen.
  for (const n of [1, 2]) {
    const f = await scan(fs.readFileSync(path.join(__dirname, 'fixtures', 'zoho-outforce', 'first-name-' + n + '.html'), 'utf8'));
    ok(f.map((x) => (x.required ? '!' : '') + x.question).join(' | ') === 'Salutation | !First Name *', 'Zoho Recruit, live row ' + (n === 1 ? 'before' : 'after') + ' the choice: ' + f.map((x) => x.question).join(' | '));
  }
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll label-value tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
