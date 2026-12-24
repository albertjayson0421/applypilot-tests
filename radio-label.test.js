// v0.5.46: a Yes / No question built with Radix (shadcn/ui) is a group of round buttons without a text; the answers are in the <label> beside
// or around them. The scan did not read those labels and left the whole question out. (With the real library: site-language-lab.test.js.)
// v0.5.47: help between the question and the answers became the question, ids that are used in several groups lost whole groups, options that
// are switched off were offered, a group in a <fieldset> was listed twice. The same for plain radio boxes. (All mixtures: radio-matrix.test.js.)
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
  d.addEventListener('click', (e) => { const x = e.target.closest?.('button[role=radio]'); if (!x) return; for (const y of x.closest('[role=radiogroup],fieldset').querySelectorAll('[role=radio]')) { y.setAttribute('aria-checked', String(y === x)); y.dataset.state = y === x ? 'checked' : 'unchecked'; } });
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
  // v0.5.47: [html, the cards that must be listed: question, answers, sensitive]
  const V = 'Will you need visa sponsorship?', R = 'Are you willing to relocate?', off = (id, t) => pair(id, t).replace('role="radio"', 'role="radio" disabled'), group = (x = pair('a', 'Yes') + pair('b', 'No')) => `<div role="radiogroup">${x}</div>`;
  const box = (id, t, name = 'v', more = '') => `<div><input type="radio" name="${name}" id="${id}" value="on" ${more}><label for="${id}">${t}</label></div>`, plain = box('a', 'Yes') + box('b', 'No');
  const LISTS = {
    'help between question and answers (shadcn field)': [`<fieldset><label>${V}</label><p data-slot="field-description">Select one option.</p>${group()}</fieldset>`, [V, 'Yes/No', true]],
    'the same with a legend': [`<fieldset><legend>${V}</legend><p data-slot="field-description">This helps us to plan.</p>${group()}</fieldset>`, [V, 'Yes/No', true]],
    'help that belongs to the group by its id': [`<div><label for="g">${V}</label><p id="g-d">This helps us to plan.</p><div role="radiogroup" id="g" aria-describedby="g-d">${pair('a', 'Yes')}${pair('b', 'No')}</div></div>`, [V, 'Yes/No', true]],
    'an instruction that says of itself nothing': [`<div><p>${V}</p><p>Please select one option.</p>${group()}</div>`, [V, 'Yes/No', true]],
    'an explanation below the question': [`<div><p>${V}</p><p>We ask everybody this.</p>${group()}</div>`, [V + ' — We ask everybody this.', 'Yes/No', true]],
    'the bare word "Required" in between': [`<div><p>${V}</p><span>Required</span>${group()}</div>`, [V, 'Yes/No', true]],
    'the question is bare text': [`<div>${V}${group()}</div>`, [V, 'Yes/No', true]],
    'the question is bare text with a bold word, below a section title': [`<div><h2>Eligibility</h2>Will you need <b>visa</b> sponsorship?${group()}</div>`, [V, 'Yes/No', true]],
    'a scale with words at its ends': [`<fieldset><legend>How do you like it?</legend><div role="radiogroup"><span>Not at all</span>${pair('a', '1')}${pair('b', '2')}<span>Very much</span></div></fieldset>`, ['How do you like it?', '1/2', false]],
    'the same ids in two groups': [`<div><p>${R}</p>${group()}</div><div><p>${V}</p>${group()}</div>`, [R, 'Yes/No', false], [V, 'Yes/No', true]],
    'the same ids, all buttons in one row': [`<div><p>${R}</p>${group(`${dot('a')}<label for="a">Yes</label>${dot('b')}<label for="b">No</label>`)}</div><div><p>${V}</p>${group(`${dot('a')}<label for="a">Yes</label>${dot('b')}<label for="b">No</label>`)}</div>`, [R, 'Yes/No', false], [V, 'Yes/No', true]],
    'the first option is switched off': [`<p>Which plan?</p>${group(off('a', 'Free') + pair('b', 'Basic') + pair('c', 'Pro'))}`, ['Which plan?', 'Basic/Pro', false]],
    'the last option is switched off': [`<p>Which plan?</p>${group(pair('a', 'Free') + pair('b', 'Basic') + off('c', 'Pro'))}`, ['Which plan?', 'Free/Basic', false]],
    'in a fieldset, without a radiogroup': [`<fieldset><legend>${R}</legend>${dot('a')}<label for="a">Yes</label>${dot('b')}<label for="b">No</label></fieldset>`, [R, 'Yes/No', false]],
    'in a fieldset, each in a row of its own': [`<fieldset><legend>${R}</legend>${pair('a', 'Yes')}${pair('b', 'No')}</fieldset>`, [R, 'Yes/No', false]],
    'the label of the question points at the first button': [`<div><label for="a">${V}</label>${group()}</div>`, [V, 'Yes/No', true]],
    'a label around the whole group': [`<label><span>${V}</span>${group()}</label>`, [V, 'Yes/No', true]],
    'plain radio boxes: the question is plain text, an instruction below it': [`<div><p>${V}</p><p>Select one option.</p><div>${plain}</div></div>`, [V, 'Yes/No', true]],
    'plain radio boxes: a section title above the question': [`<div><h2>Eligibility</h2><p>${V}</p><div>${plain}</div></div>`, ['Eligibility — ' + V, 'Yes/No', true]],
    'plain radio boxes: the first one is switched off': [`<div><h3>Which plan?</h3>${box('a', 'Free', 'v', 'disabled')}${box('b', 'Basic')}${box('c', 'Pro')}</div>`, ['Which plan?', 'Basic/Pro', false]],
    'plain radio boxes: the label of the question points at the first box': [`<div><label for="a">${V}</label><div>${plain}</div></div>`, [V, 'Yes/No', true]],
    'plain radio boxes: the same ids in two groups': [`<div><p>${R}</p>${plain}</div><div><p>${V}</p>${plain.replace(/name="v"/g, 'name="w"')}</div>`, [R, 'Yes/No', false], [V, 'Yes/No', true]],
    'plain radio boxes: a text without a question mark stays out of it': [`<div><span>Strongly disagree</span>${box('a', '1', 'rating')}${box('b', '2', 'rating')}<span>Strongly agree</span></div>`, ['rating', '1/2', false]],
  };
  for (const [n, [html, ...want]] of Object.entries(LISTS)) {
    const { scan, fill, d } = open(html), cards = (await scan()).fields.filter((f) => /^(?:radio|button-group)$/.test(f.type)), say = (l) => l.map((x) => x.join(', ')).join(' | ');
    const got = cards.map((f) => [f.question, f.options.map((o) => o.label).join('/'), f.manual]);
    ok(say(got) === say(want), `${n}: ${say(got) || 'not listed'}`); if (got.length !== want.length) continue;
    // The last answer of the first card, the first answer of the second.
    const said = await fill(cards.map((f, i) => item(f, f.options[i ? 0 : f.options.length - 1].label))), on = [...d.querySelectorAll('[role=radio],input[type=radio]')].filter((x) => x.checked || x.getAttribute('aria-checked') === 'true').map((x) => x.parentElement.textContent.trim() || x.id), now = (await scan()).fields.filter((f) => f.type === 'radio');
    ok(said.every((x) => x === 'Filled') && on.length === want.length && now.every((f, i) => f.existing && f.options.find((o) => o.value === f.existingValue)?.label === want[i][1].split('/').at(i ? 0 : -1)), `  and filled: ${said.join()} (${now.map((f) => f.options.find((o) => o.value === f.existingValue)?.label).join()})`);
  }
  { const { scan } = open(`<div role="radiogroup" aria-label="${V}"><input type="radio" role="radio" name="v" aria-label="Yes"><input type="radio" role="radio" name="v" aria-label="No" checked></div>`), f = (await scan()).fields.find((x) => x.question === V);
    ok(f?.existing && f.existingValue === '1', 'plain radio boxes with names of their own: the answer that is there is seen'); }
  { const { scan, d, fill } = open(`<p>Which plan?</p>${group(pair('a', 'Free') + pair('b', 'Basic') + pair('c', 'Pro'))}`), f = (await scan()).fields.find((x) => x.type === 'radio'); d.getElementById('c').disabled = true;
    ok(!/^Filled/.test((await fill([item(f, 'Pro')]))[0]) && d.getElementById('c').getAttribute('aria-checked') === 'false', 'an option that was switched off after the scan is not chosen'); }
  { const tick = (id, t) => `<label><input type="checkbox" name="t" value="${id}"> ${t}</label>`, ticks = `<div>${tick('p', 'Python')}${tick('j', 'Java')}</div>`;
    for (const [n, help] of Object.entries({ 'an instruction': '<p>Select all that apply.</p>', 'a line of help': '<p class="form-description">We use all of them.</p>' })) { const { scan } = open(`<div><p>Which tools do you know?</p>${help}${ticks}</div>`), f = (await scan()).fields.find((x) => x.type === 'checkbox-group'); ok(f?.question === 'Which tools do you know?', `tick boxes with ${n} between question and answers: ${f?.question}`); }
    const { scan } = open(`<div><p>Select all that apply.</p>${ticks}</div>`), f = (await scan()).fields.find((x) => x.type === 'checkbox-group'); ok(f?.question === 'Select all that apply.', 'without another text the instruction stays the title: ' + f?.question); }
  console.log(bad ? `\n${bad} radio-label test(s) FAILED` : '\nAll radio-label tests passed'); process.exit(bad ? 1 : 0);
})();
