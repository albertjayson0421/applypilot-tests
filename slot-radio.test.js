// v0.5.7: a radio group built as a web component, where the options are handed into the group through a slot
// (SmartRecruiters screening page: <spl-radio-group> holds <fieldset role=radiogroup><slot>, the <spl-radio role=radio> options sit outside it).
// Uses the page snapshot of the report from 2026-12-19 (fixtures/smartrecruiters-sgs-screening).
const fs = require('fs'); const path = require('path');
const { fn, page, scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const fx = path.join(__dirname, 'fixtures', 'smartrecruiters-sgs-screening');
const html = fs.readFileSync(path.join(fx, 'form.html'), 'utf8'), url = JSON.parse(fs.readFileSync(path.join(fx, 'meta.json'), 'utf8')).url;
(async () => {
  const w = page(html, url);
  w.eval('(' + fn('shadowDom') + ')()');
  // Like the component: a click on an option (or on the label inside it) selects it and clears the others of its group.
  for (const r of w.document.querySelectorAll('spl-radio')) r.addEventListener('click', () => { for (const x of r.parentNode.querySelectorAll('spl-radio')) x.setAttribute('aria-checked', String(x === r)); });
  const scan = async () => w.eval('(' + fn('scanPage') + ')')(); const fill = async items => w.eval('(' + fn('fillPage') + ')')(items, url);
  const r = await scan(); const radios = r.fields.filter(f => f.type === 'radio');
  console.log(radios.map(f => f.question + ' [' + f.options.map(o => o.label).join('/') + ']' + (f.required ? ' required' : '') + (f.manual ? ' manual' : '')).join('\n'));
  const want = ['Do you have any relatives currently working for SGS Group? *', 'Did you recently apply for the same position in the last 6 months? *', 'Are you comfortable with telling us how you describe your gender? *'];
  ok(radios.length === 3 && want.every(q => radios.some(f => f.question === q)), 'the three Yes/No questions are scanned with their full wording');
  ok(radios.every(f => f.options.map(o => o.label).join('/') === 'Yes/No'), 'each has the options Yes and No');
  ok(radios.every(f => f.required && !f.existing), 'they are required and not answered yet');
  ok(radios.find(f => /gender/.test(f.question))?.manual && !radios[0].manual, 'only the gender question is held for the user');
  ok(r.fields.filter(f => f.type === 'combobox').length === 3 && r.fields.some(f => f.type === 'checkbox'), 'the fields found before are still found');
  const item = (f, v) => ({ id: f.id, value: v, type: f.type, i: r.fields.indexOf(f), question: f.question, options: f.options, manual: f.manual, recoverable: true, nth: 0, of: 1 });
  const out = await fill([item(radios[0], '1'), item(radios[1], '1')]);
  console.log('fill:', JSON.stringify(out));
  ok(out.every(x => x === 'Filled'), 'choosing "No" reports Filled on both');
  const groups = [...w.document.querySelectorAll('spl-radio-group')].map(g => [...g.querySelectorAll('spl-radio')].map(x => x.getAttribute('aria-checked')).join(','));
  ok(groups[0] === 'false,true' && groups[1] === 'false,true' && groups[2] === 'false,false', 'the site holds No, No and nothing for the third: ' + groups.join(' | '));
  const again = await scan(); const a2 = again.fields.filter(f => f.type === 'radio');
  ok(a2.filter(f => f.existing && f.existingValue === '1').length === 2 && a2.filter(f => !f.existing).length === 1, 'a rescan reads the two answers');
  ok((await fill([item(a2.find(f => f.existing), '0')]))[0] === 'Skipped existing radio', 'an answered question is not changed without overwrite');
  w.close();
  // A plain ARIA group still works, and a label attribute alone is enough for an option name.
  const p = (await scanHtml('<form novalidate><div id="l">Willing to relocate?</div><div role="radiogroup" aria-labelledby="l"><div role="radio" aria-checked="false">Yes</div><div role="radio" aria-checked="false" label="No"></div></div><button type="submit">Send</button></form>')).fields;
  ok(p.length === 1 && p[0].question === 'Willing to relocate?' && p[0].options.map(o => o.label).join('/') === 'Yes/No', 'a plain role=radiogroup is unchanged: ' + JSON.stringify(p.map(f => [f.question, f.options.map(o => o.label)])));
  console.log(bad ? bad + ' FAILED' : 'slot-radio: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
