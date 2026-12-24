// v0.5.46: a Yes / No question built with Radix (shadcn/ui) is a group of round buttons without a text; the answers are in the <label> beside
// or around them. The scan did not read those labels and left the whole question out. (With the real library: site-language-lab.test.js.)
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const dot = (id, checked = false) => `<button type="button" role="radio" aria-checked="${checked}" data-state="${checked ? 'checked' : 'unchecked'}" id="${id}" data-slot="radio-group-item" tabindex="-1"></button>`;
const pair = (id, text, checked) => `<div class="flex items-center gap-3">${dot(id, checked)}<label data-slot="label" for="${id}">${text}</label></div>`;
const Q = 'Are you legally allowed to work in the US?';
const CASES = {
  'the question in a label above the group': `<div class="grid gap-3"><label data-slot="label">${Q}</label><div role="radiogroup" aria-required="false">${pair('a', 'Yes')}${pair('b', 'No')}</div></div>`,
  'the question tied to the group': `<label id="q">${Q}</label><div role="radiogroup" aria-labelledby="q">${pair('a', 'Yes')}${pair('b', 'No')}</div>`,
  'the labels around the buttons': `<div role="radiogroup" aria-label="${Q}"><label>${dot('a')} Yes</label><label>${dot('b')} No</label></div>`,
  'an answer with a line of help': `<div role="radiogroup" aria-label="${Q}"><label for="a"><div><div>Yes</div><p>I have a permit</p></div>${dot('a')}</label><label for="b"><div><div>No</div><p>I need a visa</p></div>${dot('b')}</label></div>`,
  'plain radio boxes that also carry the role': `<div role="radiogroup" aria-label="${Q}"><input type="radio" role="radio" name="w" id="a" value="y"><label for="a">Yes</label><input type="radio" role="radio" name="w" id="b" value="n"><label for="b">No</label></div>`,
};
const open = (html) => {
  const w = page(`<!doctype html><html lang="en"><body><form><div><label for="fn">First name</label><input id="fn"></div>${html}</form></body></html>`, 'https://jobs.example.com/apply/1'), d = w.document;
  // What the library does when one of its buttons is chosen.
  d.addEventListener('click', (e) => { const x = e.target.closest?.('button[role=radio]'); if (!x) return; for (const y of x.closest('[role=radiogroup]').querySelectorAll('[role=radio]')) { y.setAttribute('aria-checked', String(y === x)); y.dataset.state = y === x ? 'checked' : 'unchecked'; } });
  w.eval('(' + fn('shadowDom') + ')()');
  return { d, scan: () => w.eval('(' + fn('scanPage') + ')')(), fill: (items) => w.eval('(' + fn('fillPage') + ')')(items, w.location.href) };
};
const item = (f, label, more) => ({ id: f.id, value: f.options.find((o) => o.label.startsWith(label)).value, type: f.type, i: 0, question: f.question, options: f.options, manual: false, recoverable: true, ...more });
(async () => {
  for (const [n, html] of Object.entries(CASES)) {
    const { d, scan, fill } = open(html), f = (await scan()).fields.find((x) => x.question === Q);
    ok(f?.type === 'radio' && f.options.length === 2 && f.options[0].label.startsWith('Yes') && f.options[1].label.startsWith('No') && !f.existing, `${n}: listed with its answers (${f ? f.type + ': ' + f.options.map((o) => o.label).join(' / ') : 'not listed'})`);
    if (!f) continue;
    const [said] = await fill([item(f, 'No')]), b = d.getElementById('b'); ok(said === 'Filled' && (b.checked || b.getAttribute('aria-checked') === 'true'), `  and it is filled: ${said}`);
    const now = (await scan()).fields.find((x) => x.question === Q); ok(now?.existing && now.options.find((o) => o.value === now.existingValue)?.label.startsWith('No'), `  and the answer is read back (${now?.existingValue})`);
  }
  { const { scan, fill, d } = open(`<label id="q">${Q}</label><div role="radiogroup" aria-labelledby="q">${pair('a', 'Yes', true)}${pair('b', 'No')}</div>`), f = (await scan()).fields.find((x) => x.question === Q);
    ok(f?.existing && f.options.find((o) => o.value === f.existingValue).label === 'Yes', 'an answer that is there already counts as the answer');
    ok(/^Skipped/.test((await fill([item(f, 'No')]))[0]) && d.getElementById('a').getAttribute('aria-checked') === 'true', 'and is not replaced without an approved change');
    ok((await fill([item(f, 'No', { overwrite: true })]))[0] === 'Filled' && d.getElementById('b').getAttribute('aria-checked') === 'true', 'an approved change replaces it'); }
  { const { scan, fill, d } = open(CASES['plain radio boxes that also carry the role'].replace('id="a"', 'id="a" checked')), f = (await scan()).fields.find((x) => x.question === Q);
    ok(/^Skipped/.test((await fill([item(f, 'No')]))[0]) && d.getElementById('a').checked, 'a plain radio box that is chosen already is not replaced without an approved change'); }
  console.log(bad ? `\n${bad} radio-label test(s) FAILED` : '\nAll radio-label tests passed'); process.exit(bad ? 1 : 0);
})();
