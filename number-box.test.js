// v0.5.10: a number box (<input type=number>) drops anything that is not a plain number, so an answer such as "$15,000" left it empty
// and the card said "Check validation". The fill now hands it the number alone. An option already chosen on the site is named as the reason.
// Uses the page snapshot of the report from 2026-12-19 (fixtures/smartrecruiters-eac-screening), with the two salary boxes emptied.
const fs = require('fs'); const path = require('path');
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const fx = path.join(__dirname, 'fixtures', 'smartrecruiters-eac-screening');
const html = fs.readFileSync(path.join(fx, 'form.html'), 'utf8'), url = JSON.parse(fs.readFileSync(path.join(fx, 'meta.json'), 'utf8')).url;
(async () => {
  const w = page(html, url);
  w.eval('(' + fn('shadowDom') + ')()');
  // The dropdown questions are most of the page and play no part here: without them the test stays fast.
  for (const x of w.document.querySelectorAll('sr-question-field-select,sr-question-field-eeo,sr-question-field-files')) x.remove();
  const scan = async () => w.eval('(' + fn('scanPage') + ')')(); const fill = async items => w.eval('(' + fn('fillPage') + ')')(items, url);
  let r = await scan();
  const item = (f, v) => ({ id: f.id, value: v, type: f.type, i: r.fields.indexOf(f), question: f.question, options: f.options, manual: f.manual, recoverable: true, nth: 0, of: 1 });
  const box = f => w.document.querySelector('[data-applypilot="' + f.id + '-0"]');
  const pay = () => r.fields.filter(f => f.type === 'number');
  ok(pay().length === 2 && pay().every(f => !f.existing), 'the two salary boxes are scanned as empty number boxes');
  { const p = w.document.createElement('input'); p.type = 'number'; p.value = '$15,000'; ok(p.value === '', 'a number box keeps nothing of "$15,000" (the cause)'); }
  let out = await fill([item(pay()[0], '$15,000'), item(pay()[1], '18k USD per year')]);
  console.log('fill:', JSON.stringify(out));
  ok(out.every(x => x === 'Filled'), '"$15,000" and "18k USD per year" report Filled');
  r = await scan();
  ok(box(pay()[0]).value === '15000' && box(pay()[1]).value === '18000', 'the site holds 15000 and 18000: ' + box(pay()[0]).value + ' / ' + box(pay()[1]).value);
  ok(pay().every(f => f.existing), 'a rescan reads both as filled');
  ok((await fill([item(pay()[0], '15,000.00')]))[0] === 'Filled', 'the same amount written another way counts as already filled');
  r = await scan();
  for (const x of pay()) { box(x).value = ''; }
  r = await scan();
  out = await fill([item(pay()[0], '15000-18000'), item(pay()[1], 'negotiable')]);
  console.log('fill:', JSON.stringify(out)); r = await scan();
  ok(out.every(x => /^This box takes one number/.test(x)) && pay().every(f => box(f).value === ''), 'a range or words are not guessed at: the note asks for one number');
  // Other ways of writing one amount; a decimal or a negative number is written as it is and refused by this box itself (whole numbers from 0 up).
  const rounds = [[[' 15 000 ', '15000', 'Filled'], ['€15.5k', '15500', 'Filled']], [['1,234,567 USD', '1234567', 'Filled'], ['5 years', '5', 'Filled']], [['12,5', '12.5', 'Check validation'], ['-3', '-3', 'Check validation']]];
  for (const pair of rounds) {
    for (const x of pay()) box(x).value = '';
    r = await scan();
    const res = await fill(pair.map((c, k) => item(pay()[k], c[0]))); r = await scan();
    pair.forEach((c, k) => ok(res[k] === c[2] && box(pay()[k]).value === c[1], JSON.stringify(c[0]) + ' → ' + c[1] + ' (' + res[k] + ', ' + box(pay()[k]).value + ')'));
  }
  // The protected-veteran question already has "Yes" chosen on the site: it is left alone, whatever the card says.
  const vet = r.fields.find(f => /protected veteran/.test(f.question));
  ok(vet?.existing && vet.options[Number(vet.existingValue)]?.label === 'Yes', 'the scan reads "Yes" as chosen for the protected-veteran question');
  ok((await fill([item(vet, '2')]))[0] === 'Skipped existing radio', 'a different answer on the card does not change the choice on the site');
  ok([...w.document.querySelectorAll('spl-radio-group')].pop().querySelector('spl-radio[aria-checked=true]')?.getAttribute('label') === 'Yes', 'the site still holds "Yes"');
  w.close();
  // The panel names the option that is already chosen, and the model is told a number box takes digits only.
  const src = fs.readFileSync(path.join(require('./ext'), 'panel.js'), 'utf8');
  ok(/results\[j\] === 'Skipped existing radio' && !fields\[a\.i\]\.existing/.test(src) && /the site already has '/.test(src) && /selected for this question/.test(src), 'the card says which option the site already has');
  ok(/f\.type === 'number' && !f\.range \? \{ format: 'one number, digits only' \}/.test(src), 'the prompt asks for one number, digits only, for a number box');
  console.log(bad ? bad + ' FAILED' : 'number-box: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
