// v0.5.42: a dropdown that is a button opening a dialog ("Type or select an option", Typeform / Radix popover):
// the scan opens it once to read the options, and the fill picks the answer, typing it into the popup's search box when
// the popup lists options only after typing.
const { page, fn } = require('./lib/page');

const FORM = `<div class="q"><div class="t"><span>9</span><label for="dropdown-x">Which role are you applying to?<span>*</span></label></div>
<div class="a"><div><button type="button" id="trig" aria-haspopup="dialog" aria-expanded="false" aria-controls="pop">Type or select an option</button></div></div></div>`;
const widget = (searchFirst) => `
const ROLES = ['Lead Software Developer', 'Senior Software Developer', 'QA Engineer'];
const trig = document.getElementById('trig');
const show = (q) => {
  const lb = document.getElementById('lb'); if (!lb) return;
  const t = q.trim().toLowerCase();
  lb.replaceChildren(...ROLES.filter((r) => (${searchFirst} ? t && r.toLowerCase().includes(t) : r.toLowerCase().includes(t))).map((r) => {
    const li = document.createElement('div'); li.setAttribute('role', 'option'); li.textContent = r;
    li.addEventListener('click', () => { trig.textContent = r; document.getElementById('pop').remove(); trig.setAttribute('aria-expanded', 'false'); });
    return li;
  }));
};
trig.addEventListener('click', () => {
  if (document.getElementById('pop')) { document.getElementById('pop').remove(); trig.setAttribute('aria-expanded', 'false'); return; }
  const d = document.createElement('div'); d.id = 'pop'; d.setAttribute('role', 'dialog');
  d.innerHTML = '<label><input type="checkbox" id="cb"> Show archived</label><input id="q" role="combobox" aria-controls="lb" placeholder="Search"><div id="lb" role="listbox"></div>';
  document.body.append(d); trig.setAttribute('aria-expanded', 'true');
  d.querySelector('#q').addEventListener('input', (ev) => { window.lastQ = ev.target.value; show(ev.target.value); });
  show('');
});`;

(async () => {
  let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
  const run = async (searchFirst, value = 'Lead Software Developer') => {
    const w = page(FORM, 'https://acme.typeform.com/to/abc');
    w.eval(widget(searchFirst));
    const r = await w.eval('(' + fn('scanPage') + ')')();
    const f = r.fields.find((x) => /role are you applying/.test(x.question));
    let res = null;
    if (f) {
      const item = { id: f.id, value, type: f.type, i: 0, question: f.question, options: f.options, manual: f.manual, recoverable: true, nth: 0, of: 1 };
      res = (await w.eval('(' + fn('fillPage') + ')')([item], w.location.href))[0];
    }
    const out = { f, res, shown: w.document.getElementById('trig').textContent, open: !!w.document.getElementById('pop'), cb: w.document.getElementById('cb'), q: w.document.getElementById('q') };
    if (out.cb) out.cb = { value: out.cb.value, checked: out.cb.checked };
    out.q = w.lastQ;
    w.close();
    return out;
  };
  const a = await run(false);
  ok(a.f && a.f.type === 'combobox' && a.f.required, 'scan: the dialog dropdown is a required question (' + (a.f && a.f.question) + ')');
  ok(a.f && a.f.options.length === 3, 'scan: its options are read by opening it once (' + (a.f && a.f.options.map((o) => o.label).join(', ')) + ')');
  ok(!a.open, 'scan: the popup is closed again');
  ok(a.res === 'Filled' && a.shown === 'Lead Software Developer', 'fill: the answer is picked (' + a.res + ', ' + a.shown + ')');
  const b = await run(true);
  ok(b.res === 'Filled' && b.shown === 'Lead Software Developer', 'fill: a popup that lists options only after typing gets the answer typed into its search box (' + b.res + ', ' + b.shown + ')');
  ok(!b.cb || (b.cb.value === 'on' && !b.cb.checked), 'fill: a tick box in the popup is never typed into');
  const c = await run(true, 'Product Manager');
  ok(c.res !== 'Filled' && c.shown === 'Type or select an option', 'fill: no matching option leaves the dropdown unset (' + c.res + ')');
  ok(c.q === '', 'fill: the popup search box is cleared when nothing matched (' + JSON.stringify(c.q) + ')');
  console.log(bad ? bad + ' FAILED' : 'typeform-dropdown-fill: all passed'); process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error('ERR', e); process.exit(2); });
