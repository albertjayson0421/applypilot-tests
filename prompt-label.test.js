// v0.4.120: Rippling ATS (report 2026-12-18). A dropdown whose only name is its own prompt (aria-label "Select") was listed as
// "Select (1 of 3)" with no options: the question is the text above it. And an upload is confirmed by the site's own message
// ("File x.pdf uploaded successfully") when the site clears the file input and shows a shortened name.
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const custom = (id, q, inner) => `<div class="marginY--36"><div class="paddingX--16"><div class="marginBottom--4"><p class="css-i4dt0z">${q}<div class="css-18yxg8r"></div></p></div></div><div class="css-2a15f5" data-testid="field"><div class="css-1fttcpj"><div data-testid="customQuestions.${id}" class="css-1y9duzt">${inner}</div><div data-testid="screen-reader-only" id="tip-${id}"></div></div></div></div>`;
const select = (id, label, labelledby = '', shown = 'Select') => `<div><div data-testid="select-controller"><div class="css-18c1nrl"><div id="${id}" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" ${labelledby ? 'aria-labelledby="' + labelledby + '" ' : ''}aria-label="${label}" aria-required="true" aria-invalid="false" aria-disabled="false" tabindex="0"><p class="css-1lilszh">${shown}</p></div></div><div class="css-1n36xaa"><span data-icon="CARET_DOWN" aria-hidden="true"></span></div></div></div>`;
const FORM = `<form>
<div class="css-fuqajr" data-testid="field"><div class="css-1t3wc3r"><span id="field-8-label">CV</span><span>*</span></div><div class="css-1fttcpj"><div data-testid="screen-reader-only" id="file-input-10"></div><label data-testid="resume" tabindex="-1" aria-labelledby="file-input-10 field-8-label"><input accept=".doc,.docx,.pdf" data-testid="input-resume" type="file" id="cv"><div class="zone" id="zone"><span>Drop or select (.doc / .docx / .pdf)</span></div></label></div></div>
<div class="css-fuqajr" data-testid="field"><div class="css-1t3wc3r"><span id="field-12-label">First name</span><span>*</span></div><div class="css-1fttcpj"><div data-testid="first_name"><input id="field-12" aria-required="true" placeholder="First name" aria-labelledby="field-12-label"></div></div></div>
${custom('a', 'What is your Chess.com username?', '<input id="field-67" aria-required="true" autocomplete="off">')}
${custom('b', 'For how long have you been writing production code in PHP?', select('field-79', 'Select'))}
${custom('c', 'Have you designed or implemented a backend system handling &gt;100k requests/day?', select('field-85', 'Select'))}
${custom('d', 'We use AI tools regularly in engineering (coding, review, debugging, design). Which best describes you?', select('field-99', 'Select'))}
<div class="css-fuqajr" data-testid="field"><div class="css-1t3wc3r"><span id="field-113-label">Gender</span></div><div class="css-1fttcpj"><div data-testid="eeoc.gender">${select('field-113', 'Select...', 'field-113-label', '')}</div></div></div>
<button type="submit">Apply</button></form>`;
const OPTS = { 'field-79': ['Less than 1 year', '1-3 years', '3-5 years', '5+ years'], 'field-85': ['Yes', 'No'], 'field-99': ['I use AI daily', 'I use AI sometimes', 'I do not use AI'], 'field-113': ['Male', 'Female', 'Non-binary', 'Choose not to disclose'] };
function make({ said = true } = {}) {
  const w = page(FORM, 'https://ats.example.com/en-GB/acme/jobs/1/apply'); const d = w.document;
  // The site's dropdown: the list is built only while it is open, in a layer at the end of the page.
  for (const [id, opts] of Object.entries(OPTS)) { const e = d.getElementById(id); let list = null;
    const close = () => { list?.remove(); list = null; e.setAttribute('aria-expanded', 'false'); e.removeAttribute('aria-controls'); };
    const open = () => { list = d.createElement('div'); list.id = id + '-list'; list.setAttribute('role', 'listbox'); for (const o of opts) { const x = d.createElement('div'); x.setAttribute('role', 'option'); x.textContent = o; x.addEventListener('click', () => { e.textContent = o; close(); }); list.append(x); } d.body.append(list); e.setAttribute('aria-expanded', 'true'); e.setAttribute('aria-controls', list.id); };
    e.addEventListener('click', () => (list ? close() : open())); e.addEventListener('keydown', ev => { if (ev.key === 'Escape') close(); }); }
  // The site's upload: it takes the file, empties the input, shows a shortened name and tells screen readers the full one.
  w.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(w.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  d.getElementById('cv').addEventListener('change', e => { const n = e.target.files[0].name; e.target.files = [];
    d.getElementById('file-input-10').textContent = 'Total 1 file selected';
    d.getElementById('zone').innerHTML = `<div><div data-testid="chip"><div role="button" tabindex="0" aria-label="Preview file: ${n.slice(0, 15)}...pdf"><div><div>${n.slice(0, 15)}...pdf</div></div></div><div data-testid="screen-reader-only">remove</div><div role="button" tabindex="0"><span data-icon="CLOSE" aria-hidden="true"></span></div></div>` + (said ? `<div data-testid="screen-reader-only" role="status" aria-live="polite">File ${n} uploaded successfully</div>` : `<div role="status" aria-live="polite">File ${n} could not be uploaded</div>`) + '</div>'; });
  return { w, d, scan: w.eval('(' + fn('scanPage') + ')'), fill: w.eval('(' + fn('fillPage') + ')') };
}
const att = { name: 'Jane_Doe_Arguelles_Resume.pdf', type: 'application/pdf', size: 4, base64: 'JVBERg==', lastModified: 1 };
(async () => {
  let p = make(); let r = await p.scan();
  console.log(r.fields.map(f => f.type + ' | ' + f.question + ' | ' + f.options.map(o => o.label).join('/')).join('\n'));
  const by = re => r.fields.find(f => re.test(f.question));
  ok(!r.fields.some(f => /^Select/.test(f.question)), 'no dropdown is named by its prompt ("Select (1 of 3)")');
  const php = by(/^For how long have you been writing production code in PHP\?/), big = by(/^Have you designed/), ai = by(/^We use AI tools/);
  ok(!!php && !!big && !!ai && [php, big, ai].every(f => f.type === 'combobox' && f.required), 'the three dropdowns carry the question written above them and are required');
  ok(php?.options.length === 4 && big?.options.length === 2 && ai?.options.length === 3, 'their options are read: ' + [php, big, ai].map(f => f?.options.length));
  ok(by(/^Gender$/)?.options.length === 4 && !!by(/^What is your Chess\.com username\?/) && !!by(/^First name/), 'the labelled dropdown and the text boxes are named as before');
  ok(!p.d.querySelector('[role=listbox]') && !p.d.querySelector('[aria-expanded=true]'), 'every dropdown is closed again after the scan');
  const item = (f, value, extra = {}) => ({ id: f.id, value, type: f.type, i: 0, question: f.question, options: f.options, recoverable: true, ...extra });
  let res = await p.fill([item(php, '5+ years'), item(big, 'Yes')], p.w.location.href);
  console.log('fill:', res);
  ok(res.join() === 'Filled,Filled' && p.d.getElementById('field-79').textContent === '5+ years' && p.d.getElementById('field-85').textContent === 'Yes', 'the dropdowns are filled with the approved options');
  const cv = by(/^CV/);
  let t = Date.now(); res = await p.fill([item(cv, att.name, { manual: true, attachment: att })], p.w.location.href);
  ok(res[0] === 'Filled' && Date.now() - t < 12000, 'upload confirmed by the site\'s message although the input is emptied and the name is shortened: ' + res[0] + ' ' + ((Date.now() - t) / 1000).toFixed(1) + 's');
  p = make({ said: false }); r = await p.scan();
  res = await p.fill([item(r.fields.find(f => /^CV/.test(f.question)), att.name, { manual: true, attachment: att })], p.w.location.href);
  ok(/not confirmed/.test(res[0]), 'a message that the upload failed is not taken as confirmation: ' + res[0]);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
