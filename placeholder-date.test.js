// v0.4.87 (Himalayas quick apply): a dropdown that shows the site's own placeholder ("Choose one", data-placeholder) is empty, not "already filled";
// a native date box only accepts YYYY-MM-DD, so the answer is converted before typing.
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const dd = (id, label, shown, ph) => `<div><label><span>${label}*</span></label><button type="button" role="combobox" aria-expanded="false" aria-haspopup="listbox" aria-label="${label}" aria-controls="${id}" ${ph ? 'data-placeholder=""' : ''}><span ${ph ? 'data-placeholder=""' : ''}>${shown}</span></button></div>
<div hidden><div id="${id}" role="listbox"><div role="option" aria-selected="${shown === 'PHP'}">PHP</div><div role="option" aria-selected="${shown === 'USD'}">USD</div></div></div>`;
const html = `<form>${dd('l1', 'Current Salary currency', 'Choose one', true)}${dd('l2', 'Expected Salary currency', 'USD', false)}${dd('l3', 'Bonus currency', 'Pick a currency', true)}
<div><label for="g">Date of Graduation*</label><input id="g" type="date"></div></form>`;
(async () => {
  const w = page(html, 'https://jobs.example.com/apply'); const d = w.document;
  w.eval('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');');
  const r = await w.__scan(); const f = q => r.fields.find(x => x.question.startsWith(q));
  ok(f('Current Salary currency') && !f('Current Salary currency').existing && f('Current Salary currency').options.length === 2, '"Choose one" is a placeholder: the dropdown is empty and gets an answer');
  ok(f('Bonus currency') && !f('Bonus currency').existing, 'any text the site marks with data-placeholder is not a value');
  ok(f('Expected Salary currency')?.existing && f('Expected Salary currency').existingValue === 'USD', 'a chosen value is still kept as existing');
  const g = f('Date of Graduation'); const item = v => [{ id: g.id, value: v, type: g.type, i: 0, question: g.question, options: [], manual: false, recoverable: true }];
  let res = await w.__fill(item('June 2015'), w.location.href);
  ok(/Date not recognised/.test(res[0]) && d.getElementById('g').value === '', 'a date without a day is reported, not typed (' + res[0] + ')');
  res = await w.__fill(item('June 26, 2015'), w.location.href);
  ok(res[0] === 'Filled' && d.getElementById('g').value === '2015-06-26', 'a written date is converted for a native date box (' + res[0] + ' ' + d.getElementById('g').value + ')');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
