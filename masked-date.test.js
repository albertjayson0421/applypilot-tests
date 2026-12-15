// v0.4.90: a masked date box (inputmode=tel, refuses a pasted value) is filled through its calendar, is not treated as a phone,
// the calendar is closed afterwards and its month/year boxes are never scanned as questions (Workable).
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const HTML = `<main><form><label><span id="l">Earliest Availability to Start (exact date)</span>
<div class="react-datepicker-wrapper"><div class="react-datepicker__input-container"><input type="text" inputmode="tel" id="d" required aria-labelledby="l" placeholder="MM/DD/YYYY"></div></div></label>
<div id="pop"></div><label for="n">Projects</label><input id="n" type="text" maxlength="127"></form></main>`;
function site() {
  const w = page(HTML); const d = w.document, inp = d.getElementById('d'), pop = d.getElementById('pop');
  const set = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set;
  const open = () => { if (pop.firstChild) return; pop.innerHTML = '<div class="react-datepicker"><input role="combobox" aria-haspopup="listbox" aria-label="Select month" type="text"><input role="combobox" aria-haspopup="listbox" aria-label="Select year" type="text"><div>Su Mo Tu</div>' + [17, 18, 19].map(n => '<div class="react-datepicker__day" role="option" aria-label="Choose day, December ' + n + 'th, 2026" aria-disabled="false">' + n + '</div>').join('') + '</div>'; };
  const close = () => { pop.innerHTML = ''; };
  inp.addEventListener('input', () => set.call(inp, ''));            // the mask refuses a value that was not typed key by key
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') open(); if (e.key === 'Escape') close(); });
  inp.addEventListener('click', open);
  pop.addEventListener('click', e => { const c = e.target.closest('[role=option]'); if (c) { set.call(inp, '12/' + c.textContent + '/2026'); close(); } });
  return { w, d, inp, pop };
}
(async () => {
  const s = site();
  const scan = () => s.w.eval('(' + fn('scanPage') + ')')(); const fill = (items) => s.w.eval('(' + fn('fillPage') + ')')(items, s.w.location.href);
  let r = await scan(); const f = r.fields.find(x => /Earliest/.test(x.question));
  ok(f && f.datePicker && f.dateFormat === 'MM/DD/YYYY', 'date box detected with its format');
  const res = await fill([{ id: f.id, value: '12/18/2026', type: f.type, i: 0, question: f.question, options: [], datePicker: true, dateFormat: f.dateFormat, recoverable: true }]);
  console.log('fill result:', res);
  ok(res[0] === 'Filled', 'date chosen in the calendar when typing is refused');
  ok(s.inp.value === '12/18/2026', 'the site shows the date: ' + s.inp.value);
  ok(!/country code/i.test(res[0]), 'no phone message on a date box');
  ok(!s.pop.firstChild, 'calendar closed after filling');
  // A calendar left open by the user: its own boxes are not questions and the date keeps its name.
  s.inp.click(); r = await scan();
  ok(!r.fields.some(x => /Select (month|year)/.test(x.question)), 'month and year boxes of an open calendar are not scanned');
  s.w.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
