// v0.4.118: an application form inside a popup (modal dialog), as on jobs.workable.com. The Escape key closes the whole popup there,
// so scan and fill must close a dropdown without it. Outside a popup Escape is still used. A switched-off (inert) survey is not a question.
const { JSDOM } = require('jsdom'); const { fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const FORM = `<form><div class="f"><span id="fn_label"><strong>First name</strong></span><input id="firstname" type="text" aria-labelledby="fn_label"></div>
<div class="f"><span id="deg_label"><strong>Have you completed a degree?</strong></span><div data-input-type="select"><label><input id="deg" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="deg_listbox" aria-labelledby="deg_label" placeholder="Select an option…" type="text" readonly></label></div></div>
<button type="submit">Submit application</button></form>`;
const SURVEY = `<section aria-hidden="true"><form inert><fieldset><legend>How was your experience on this website today?</legend><label><input type="radio" name="s" aria-label="Bad"></label><label><input type="radio" name="s" aria-label="Good"></label></fieldset></form></section>`;
function make(inModal) {
  const html = (inModal ? `<div id="wrap"><dialog open aria-modal="true" role="dialog" id="modal"><h2>Apply for Engineer</h2>${FORM}</dialog></div>` : `<div id="wrap"><div id="modal">${FORM}</div></div>`) + SURVEY;
  const dom = new JSDOM(html, { url: 'https://jobs.example.com/view/1', runScripts: 'outside-only', pretendToBeVisual: true }); const w = dom.window, d = w.document;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; }, configurable: true });
  w.Element.prototype.getClientRects = function () { return this.isConnected && !this.closest('[hidden]') ? [{ width: 10, height: 10 }] : []; }; w.CSS = { escape: s => s.replace(/[^\w-]/g, '\\$&') };
  w.Element.prototype.scrollIntoView = () => {};
  const seen = { escapes: 0 };
  // The site's dropdown: opens on ArrowDown or a click, closes on a click or a choice, and ignores Escape (as Workable's does).
  const inp = d.getElementById('deg'); let list = null;
  const close = () => { list?.remove(); list = null; inp.setAttribute('aria-expanded', 'false'); };
  const open = () => { if (list) return; list = d.createElement('div'); list.id = 'deg_listbox'; list.setAttribute('role', 'listbox'); for (const o of ['Computer Science Degree', 'Equivalent industry experience', 'Other']) { const el = d.createElement('div'); el.setAttribute('role', 'option'); el.textContent = o; el.addEventListener('click', () => { inp.value = o; close(); }); list.append(el); } d.body.append(list); inp.setAttribute('aria-expanded', 'true'); };
  inp.addEventListener('keydown', e => { if (e.key === 'ArrowDown') open(); });
  inp.addEventListener('click', () => (list ? close() : open()));
  // The site closes its popup on Escape, wherever the key was pressed.
  d.addEventListener('keydown', e => { if (e.key !== 'Escape') return; seen.escapes++; if (inModal) d.getElementById('wrap').remove(); });
  return { w, d, seen, scan: w.eval('(' + fn('scanPage') + ')'), fill: w.eval('(' + fn('fillPage') + ')') };
}
(async () => {
  let p = make(true); let r = await p.scan(); const deg = r.fields.find(f => /degree/.test(f.question));
  ok(!!p.d.getElementById('modal') && p.seen.escapes === 0, 'popup form: the scan sends no Escape and the popup stays open');
  ok(deg?.options.length === 3, 'popup form: the dropdown options are read: ' + deg?.options.length);
  ok(p.d.getElementById('deg').getAttribute('aria-expanded') === 'false' && !p.d.getElementById('deg_listbox'), 'popup form: the dropdown is closed again after the scan');
  ok(!r.fields.some(f => /experience on this website/.test(f.question)), 'a switched-off (inert) survey is not scanned as a question');
  const fnm = r.fields.find(f => f.question === 'First name');
  let res = await p.fill([{ id: fnm.id, value: 'Test', type: 'text', i: 0, question: fnm.question, options: [], recoverable: true }, { id: deg.id, value: 'Equivalent industry experience', type: 'combobox', i: 1, question: deg.question, options: deg.options, recoverable: true }, { id: deg.id, value: 'Not an option', type: 'combobox', i: 2, question: deg.question, options: deg.options, recoverable: true }], p.w.location.href);
  console.log('fill:', res);
  ok(res[0] === 'Filled' && res[1] === 'Filled' && p.d.getElementById('deg')?.value === 'Equivalent industry experience', 'popup form: text and dropdown are filled');
  ok(!!p.d.getElementById('modal') && p.seen.escapes === 0, 'popup form: the fill sends no Escape (also when no option matches) and the popup stays open');
  // Not in a popup: Escape is still how a dropdown is closed.
  p = make(false); r = await p.scan();
  ok(r.fields.find(f => /degree/.test(f.question))?.options.length === 3 && p.seen.escapes > 0, 'ordinary page: Escape is still sent after reading the options: ' + p.seen.escapes);
  ok(p.d.getElementById('deg').getAttribute('aria-expanded') === 'false', 'ordinary page: the dropdown is closed after the scan');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
