// v0.5.47: groups of round buttons in every mixture of button, layout of the answers, title, help, container, switched off option and ids.
// On every page two groups: each must be listed once, with its own question and exactly its own answers, and take the answer it is given.
// A run takes a sample. All pages, one ninth of them, without filling: node radio-matrix.test.js all 0/9
const { page, fn } = require('./lib/page');
const Q = 'Will you need visa sponsorship?', Q2 = 'Can you start in May?';
const RADIO = { Radix: (id, x) => `<button type="button" role="radio" aria-checked="false" id="${id}" ${x}></button>`, div: (id, x) => `<div role="radio" aria-checked="false" tabindex="0" id="${id}" ${x && 'aria-disabled="true"'}></div>`, 'plain box with a role': (id, x, n) => `<input type="radio" role="radio" name="${n}" id="${id}" value="on" ${x}>`, 'plain box': (id, x, n) => `<input type="radio" name="${n}" id="${id}" value="on" ${x}>` };
const LAYOUT = {
  'label beside, in a row': (r, id, t) => `<div class="flex">${r}<label for="${id}">${t}</label></div>`, 'label around': (r, id, t) => `<label>${r} ${t}</label>`, 'label around, with help': (r, id, t) => `<label for="${id}"><div><div>${t}</div><p>More about ${t.toLowerCase()}</p></div>${r}</label>`, 'all in one row': (r, id, t) => `${r}<label for="${id}">${t}</label>`,
  'label first': (r, id, t) => `<div><label for="${id}">${t}</label>${r}</div>`, 'list item': (r, id, t) => `<li>${r}<span>${t}</span></li>`, 'text beside': (r, id, t) => `<div>${r}<span>${t}</span></div>`, 'table row': (r, id, t) => `<tr><td>${r}</td><td><label for="${id}">${t}</label></td></tr>`,
  'aria-label': (r, id, t) => `<span>${r.replace(' id=', ` aria-label="${t}" id=`)}</span>`, 'aria-labelledby': (r, id, t) => `<div>${r.replace(' id=', ` aria-labelledby="${id}l" id=`)}<span id="${id}l">${t}</span></div>`,
};
const TITLE = { label: (q) => `<label>${q}</label>`, 'label for the first button': (q, a) => `<label for="${a}">${q}</label>`, 'label for the group': (q, a, g) => `<label for="${g}">${q}</label>`, heading: (q) => `<h3>${q}</h3>`, 'plain text': (q) => `<p>${q}</p>`, 'span in a div': (q) => `<div><span>${q}</span></div>`, 'with a star': (q) => `<div><strong>${q}</strong><span class="req">*</span></div>`, 'bare text': (q) => q, legend: (q) => `<legend>${q}</legend>` };
const HELP = { none: ['', ''], 'marked help': ['', '<p data-slot="field-description">Select one option.</p>'], 'an instruction': ['', '<p>Select one option.</p>'], 'a sentence': ['', '<p>We ask everybody this.</p>'], 'a section title above': ['<h2>Eligibility</h2>', ''], 'a section with text above': ['<h2>Eligibility</h2><p>Some questions about you.</p>', ''], 'an error': ['', '<p role="alert">Required</p>'], 'a star': ['', '<span>*</span>'] };
const BOX = {
  group: (t, h, o, g) => `<div class="field">${t}${h}<div role="radiogroup" id="${g}">${o}</div></div>`, 'group in a wrapper': (t, h, o, g) => `<div class="field"><div>${t}${h}</div><div class="control"><div role="radiogroup" id="${g}">${o}</div></div></div>`, 'title in the group': (t, h, o, g) => `<div role="radiogroup" id="${g}">${t}${h}<div>${o}</div></div>`,
  fieldset: (t, h, o, g) => `<fieldset id="${g}">${t}${h}<div>${o}</div></fieldset>`, 'group in a fieldset': (t, h, o, g) => `<fieldset>${t}${h}<div role="radiogroup" id="${g}">${o}</div></fieldset>`,
};
const OFF = { none: 0, 'the first is off': 1, 'the last is off': 2 }, IDS = { 'own ids': 0, 'the same ids': 1 };
const every = (...sets) => sets.reduce((all, set) => all.flatMap((k) => Object.keys(set).map((n) => [...k, n])), [[]]), list = every(RADIO, LAYOUT, TITLE, HELP, BOX, OFF, IDS).filter((k) => k[2] !== 'legend' || /fieldset/.test(k[4]));
const group = ([r, l, t, h, b, off], q, pre, name) => {
  const names = [...(OFF[off] === 1 ? ['Later'] : []), 'Yes', 'No', ...(OFF[off] === 2 ? ['Later'] : [])]; let o = names.map((x, i) => LAYOUT[l](RADIO[r](pre + i, x === 'Later' ? 'disabled' : '', name), pre + i, x)).join('');
  if (l === 'table row') o = `<table><tbody>${o}</tbody></table>`; if (l === 'list item') o = `<ul>${o}</ul>`;
  return `<section data-g="${name}">${BOX[b](HELP[h][0] + TITLE[t](q, pre + 0, name), HELP[h][1], o, name)}</section>`;
};
const check = async (k, fill) => {
  const w = page(`<!doctype html><html lang="en"><body><form><div><label for="fn">First name</label><input id="fn"></div>${group(k, Q, 'a', 'g1')}${group(k, Q2, k[6] === 'own ids' ? 'b' : 'a', 'g2')}<div><label for="em">Email</label><input id="em"></div></form></body></html>`, 'https://jobs.example.com/1'), d = w.document;
  try {
    d.addEventListener('click', (e) => { const x = e.target.closest?.('[role=radio]:not(input)'); if (!x || x.disabled || x.getAttribute('aria-disabled')) return; for (const y of x.closest('section').querySelectorAll('[role=radio]')) y.setAttribute('aria-checked', String(y === x)); });
    w.eval('(' + fn('shadowDom') + ')()'); const f = (await w.eval('(' + fn('pageAgent') + ')("scan",true)')).fields.filter((x) => !/^(?:First name|Email)$/.test(x.question)), a = f.find((x) => x.question.includes(Q)), c = f.find((x) => x.question.includes(Q2)), said = f.map((x) => `${x.question} [${x.options.map((y) => y.label).join('/')}]`).join(' | ');
    const own = (x) => x.options.map((y) => y.label.replace(/ ?More about.*/, '')).join('/') === 'Yes/No';
    if (!a || !c || f.length !== 2 || !own(a) || !own(c)) return said || 'nothing listed'; if (!a.manual) return 'not marked as sensitive: ' + said; if (!fill) return '';
    const item = (x, label) => ({ id: x.id, value: x.options.find((o) => o.label.startsWith(label)).value, type: x.type, i: 0, question: x.question, options: x.options, manual: false, recoverable: true }), done = await w.eval('(' + fn('fillPage') + ')')([item(a, 'No'), item(c, 'Yes')], w.location.href);
    const state = (g) => [...d.querySelectorAll(`[data-g=${g}] [role=radio],[data-g=${g}] input[type=radio]`)].map((x) => (x.checked || x.getAttribute('aria-checked') === 'true' ? 1 : 0)).join(''), want = (x) => (OFF[k[5]] === 1 ? '0' : '') + x + (OFF[k[5]] === 2 ? '0' : '');
    return state('g1') === want('01') && state('g2') === want('10') ? '' : `filled ${done.join(' / ')}: ${state('g1')} ${state('g2')} instead of ${want('01')} ${want('10')}`;
  } catch (e) { return 'stopped: ' + e.message; } finally { w.close(); }
};
(async () => {
  let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
  const all = process.argv[2] === 'all', [n, of] = all ? (process.argv[3] || '0/1').split('/').map(Number) : [0, 1];
  // The sample walks through the list in steps that share no factor with it, so that every value of every set occurs.
  const pick = (size, from) => (all ? list.filter((_, i) => i % of === n) : Array.from({ length: size }, (_, i) => list[((i + from) * 7919) % list.length]));
  const run = async (title, pages, fill) => { const wrong = []; for (const k of pages) { const said = await check(k, fill); if (said) wrong.push(k.join(' · ') + ' => ' + said); } ok(!wrong.length, `${title}: ${pages.length - wrong.length} of ${pages.length} pages${wrong.length ? '\n     ' + wrong.slice(0, 8).join('\n     ') : ''}`); };
  await run('both groups are listed, each with its own question and answers', pick(400, 0), false);
  if (!all) await run('and take the answers they are given', pick(48, 400), true);
  console.log(bad ? `\n${bad} radio-matrix test(s) FAILED` : '\nAll radio-matrix tests passed'); process.exit(bad ? 1 : 0);
})();
