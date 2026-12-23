// v0.5.32: a Yes/No choice that is already on the site (filled by ApplyPilot, by the site's resume import, or by hand) could not be
// changed from the panel: its card was locked. The card now stays open like a text box, and a choice is replaced only when the user
// edits the card and approves it again (the fill item then carries overwrite). Markup of the two questions is taken from the Workable
// report of 2026-12-21 (apply.workable.com: fieldset role=radiogroup, div role=radio around a hidden native radio).
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const q = (id, name, text) => '<div class="f"><div class="l"><span><strong>*</strong></span><span><span id="' + id + '_label"><strong>' + text + '</strong></span></span></div><div><fieldset role="radiogroup" data-ui="' + name + '" aria-labelledby="' + id + '_label">' +
  [['YES', 'true'], ['NO', 'false']].map(([l, v], k) => '<div data-ui="option" aria-labelledby="' + id + '_label r_' + id + k + '" role="radio" aria-checked="' + (k === 1) + '" aria-required="false" tabindex="' + (k ? 0 : -1) + '"><label><input aria-required="false" id="i_' + id + k + '" tabindex="-1" aria-hidden="true" type="radio" name="' + name + '" value="' + v + '"' + (k === 1 ? ' checked' : '') + '><div><div><span id="r_' + id + k + '">' + l + '</span></div></div></label></div>').join('') + '</fieldset></div></div>';
const html = '<main><form>' + q('a', 'QA_1', 'Do you have hands-on experience building and deploying responsive HTML emails in Adobe Journey Optimizer (AJO)?') + q('b', 'QA_2', 'Have you implemented personalization and dynamic content in AJO and tested emails across Outlook, Gmail, and Apple Mail?') +
  '<fieldset><legend>Are you willing to travel?</legend><label><input type="radio" name="t" value="y" checked> Yes</label><label><input type="radio" name="t" value="n"> No</label></fieldset>' +
  '<div class="g"><p id="bq">Do you hold a driving licence?</p><div role="group" aria-labelledby="bq"><button type="button" aria-pressed="true">Yes</button><button type="button" aria-pressed="false">No</button></div></div>' +
  '<button type="submit">Submit application</button></form></main>';
(async () => {
  const url = 'https://apply.workable.com/x/j/1/apply/';
  const w = page(html, url);
  w.eval('(' + fn('shadowDom') + ')()');
  // Like the site: the hidden native radio drives aria-checked of its wrapper.
  for (const i of w.document.querySelectorAll('[role=radio] input')) i.addEventListener('change', () => { for (const x of w.document.querySelectorAll('input[name="' + i.name + '"]')) x.closest('[role=radio]').setAttribute('aria-checked', String(x.checked)); });
  for (const b of w.document.querySelectorAll('[role=group] button')) b.addEventListener('click', () => { for (const x of b.parentNode.children) x.setAttribute('aria-pressed', String(x === b)); });
  let submitted = 0; w.document.querySelector('form').addEventListener('submit', (e) => { submitted++; e.preventDefault(); });
  const scan = async () => w.eval('(' + fn('scanPage') + ')')(); const fill = async items => w.eval('(' + fn('fillPage') + ')')(items, url);
  let r = await scan();
  console.log(r.fields.map(f => f.type + ' | ' + f.question + ' | ' + f.options.map(o => o.label).join('/') + ' | existing ' + f.existingValue).join('\n'));
  const item = (f, v, extra = {}) => ({ id: f.id, value: v, type: f.type, i: r.fields.indexOf(f), question: f.question, options: f.options, manual: f.manual, recoverable: true, nth: 0, of: 1, ...extra });
  const aria = () => r.fields.filter(f => /AJO/.test(f.question));
  ok(aria().length === 2 && aria().every(f => f.type === 'radio' && f.options.map(o => o.label).join('/') === 'YES/NO'), 'the two Workable questions are scanned as YES/NO choices');
  ok(aria().every(f => f.existing && f.existingValue === '1' && !f.manual), 'both are read as answered NO');
  const state = () => [...w.document.querySelectorAll('fieldset[role=radiogroup]')].map(g => [...g.querySelectorAll('[role=radio]')].map(x => x.getAttribute('aria-checked')).join(',')).join(' | ');
  ok((await fill([item(aria()[0], '0')]))[0] === 'Skipped existing radio' && state() === 'false,true | false,true', 'without the user approving a change, NO is left alone');
  let out = await fill([item(aria()[0], '0', { overwrite: true })]);
  ok(out[0] === 'Filled' && state() === 'true,false | false,true', 'after the user approves YES on the card, the first question is changed to YES and the second is untouched: ' + out[0] + ' / ' + state());
  r = await scan();
  ok(aria()[0].existingValue === '0' && aria()[1].existingValue === '1', 'a rescan reads YES and NO');
  out = await fill([item(aria()[0], '1', { overwrite: true }), item(aria()[1], '0', { overwrite: true })]);
  ok(out.every(x => x === 'Filled') && state() === 'false,true | true,false', 'both can be changed in one fill, and changed back: ' + state());
  // Plain radio buttons.
  r = await scan();
  const travel = r.fields.find(f => /travel/.test(f.question));
  const tv = () => [...w.document.querySelectorAll('input[name=t]')].map(x => x.checked).join(',');
  ok(travel?.type === 'radio' && travel.existing && travel.existingValue === '0', 'plain radio buttons: "Yes" is read as chosen');
  ok(r.fields.find(f => /driving licence/.test(f.question))?.existingValue === 'yes', 'Yes/No buttons: "Yes" is read as chosen');
  ok((await fill([item(travel, '1')]))[0] === 'Skipped existing radio' && tv() === 'true,false', 'plain radio buttons: left alone without approval');
  out = await fill([item(travel, '1', { overwrite: true })]);
  ok(out[0] === 'Filled' && tv() === 'false,true', 'plain radio buttons: changed to "No" after approval: ' + out[0]);
  // A Yes / No button pair.
  const lic = r.fields.find(f => /driving licence/.test(f.question));
  const bv = () => [...w.document.querySelectorAll('[role=group] button')].map(x => x.getAttribute('aria-pressed')).join(',');
  if (lic?.type === 'button-group') {
    ok((await fill([item(lic, 'No')]))[0] === 'Skipped existing button selection' && bv() === 'true,false', 'Yes/No buttons: left alone without approval');
    out = await fill([item(lic, 'No', { overwrite: true })]);
    ok(out[0] === 'Filled' && bv() === 'false,true', 'Yes/No buttons: changed to "No" after approval: ' + out[0]);
  } else ok(false, 'the Yes/No button pair is scanned as a button group: ' + JSON.stringify(lic));
  ok(submitted === 0, 'nothing was submitted');
  w.close();
  // The card: open for a choice already on the site. Since v0.5.40 every answer can be changed after generating or filling,
  // a sensitive (manual) one included (it is still filled only when the user ticks it); only a file stays.
  const replaceable = eval('(' + fn('replaceable') + ')');
  const f = (type, extra = {}) => ({ type, existing: true, options: [{ value: '0', label: 'Yes' }, { value: '1', label: 'No' }], ...extra });
  ok(replaceable(f('radio')) && replaceable(f('button-group')), 'the card of an answered Yes/No question stays editable');
  ok(replaceable(f('radio', { manual: true })) && replaceable(f('button-group', { manual: true })), 'a sensitive question already answered can be changed too');
  ok(!replaceable(f('radio', { existing: false })) && replaceable(f('select-one')) && replaceable(f('checkbox')) && replaceable(f('date', { datePicker: true })) && !replaceable(f('file')), 'every kind of answered field can be changed except a file');
  const src = require('./lib/page').source();
  ok(/To replace it with the answer here, tick Approve for filling and fill again\.'/.test(src) && !/does not change a choice already made on the site/.test(src), 'the card note says how to replace the choice');
  console.log(bad ? bad + ' FAILED' : 'radio-replace: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
