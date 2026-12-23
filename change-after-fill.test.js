// v0.5.40: every answer can be changed after generating or filling. A custom dropdown that already shows a value on the site
// is changed when the user edits the card and approves it (overwrite); without that approval it is left as it is.
const { page, fn } = require('./lib/page');

const FORM = `<form><label id="cl" for="country">What country will you be located in?</label>
<input id="country" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="lb" aria-labelledby="cl" value="Mexico">
<ul id="lb" role="listbox"></ul></form>`;
// The site's own widget: typing shows matching options; clicking one sets the box.
const WIDGET = `
const COUNTRIES = ['Mexico', 'Philippines', 'Peru', 'Poland'];
const box = document.getElementById('country'), lb = document.getElementById('lb');
box.addEventListener('input', () => {
  const t = box.value.trim().toLowerCase();
  lb.replaceChildren(...COUNTRIES.filter((c) => c.toLowerCase().startsWith(t)).map((c) => {
    const li = document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = c;
    li.addEventListener('click', () => { box.value = c; lb.replaceChildren(); box.setAttribute('aria-expanded', 'false'); });
    return li;
  }));
  box.setAttribute('aria-expanded', String(!!lb.children.length));
});`;

(async () => {
  let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
  const run = async (overwrite) => {
    const w = page(FORM, 'https://jobs.example.com/apply/1');
    w.eval(WIDGET);
    const r = await w.eval('(' + fn('scanPage') + ')')();
    const f = r.fields.find((x) => /country/.test(x.question));
    const item = { id: f.id, value: 'Philippines', type: f.type, i: 0, question: f.question, options: f.options, manual: f.manual, recoverable: true, nth: 0, of: 1, ...(overwrite ? { overwrite: true } : {}) };
    const res = await w.eval('(' + fn('fillPage') + ')')([item], w.location.href);
    const v = w.document.getElementById('country').value;
    w.close();
    return { f, res: res[0], v };
  };
  const a = await run(true);
  ok(a.f && a.f.type === 'combobox' && a.f.existing, 'the dropdown is scanned as answered (' + (a.f && a.f.type + ' ' + a.f.existing) + ')');
  ok(a.res === 'Filled' && a.v === 'Philippines', 'an approved change replaces the value the site shows (' + a.res + ', ' + a.v + ')');
  const b = await run(false);
  ok(b.res === 'Skipped existing value' && b.v === 'Mexico', 'without the user\'s approval of a change the site value stays (' + b.res + ', ' + b.v + ')');
  // The panel side: the card of every answered field can be edited, except a file.
  const replaceable = eval('(' + fn('replaceable') + ')');
  const f = (type, extra = {}) => ({ type, existing: true, options: [], ...extra });
  ok(['text', 'number', 'date', 'time', 'checkbox', 'combobox', 'select-one', 'radio', 'button-group', 'contenteditable'].every((t) => replaceable(f(t))), 'every answered field type can be changed');
  ok(replaceable(f('text', { datePicker: true })) && replaceable(f('radio', { manual: true })), 'date pickers and sensitive questions too');
  ok(!replaceable(f('file')) && !replaceable(f('text', { existing: false })), 'a file stays; an empty field is not a replacement');
  console.log(bad ? bad + ' FAILED' : 'change-after-fill: all passed'); process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error('ERR', e); process.exit(2); });
