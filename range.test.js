// Slider questions (input type=range), e.g. "How many years of experience…" on Teamtailor forms.
// An untouched slider is not "already filled"; its limits reach the panel; an approved number is set and the page is told.
const fs = require('fs'); const { page, fn, source } = require('./lib/page');
const src = source();
const grab = n => { const i = src.indexOf('function ' + n + '('); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
eval(grab('sliderValue') + grab('normalizeAnswer') + grab('replaceable'));
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = `<!doctype html><form>
<div class="q"><label for="r0">How many years of experience do you have in high-level technical roles?*</label>
 <span id="shown0">0</span><input type="number" name="range-custom_number" min="0" max="30" value="0" style="display:none">
 <div><input type="range" id="r0" name="a[0][range]" value="0" min="0" max="30" step="1" required style="position:absolute;width:1px;opacity:0"><div class="rangeslider"></div></div></div>
<div class="q"><label for="r1">How many years of professional experience do you have working with Go (Golang)?*</label>
 <div><input type="range" id="r1" name="a[1][range]" value="0" min="0" max="20" step="1" required></div></div>
<div class="q"><label for="r2">How confident are you with Kubernetes?</label><input type="range" id="r2" min="1" max="5" value="3"></div>
<div class="q"><label for="t0">First name</label><input type="text" id="t0"></div>
<button type="submit">Submit</button></form>`;
(async () => {
  const w = page(html); w.eval('(' + fn('shadowDom') + ')')();
  w.eval('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
  let seen = []; for (const id of ['r0', 'r1']) for (const t of ['input', 'change']) w.document.getElementById(id).addEventListener(t, e => seen.push(id + ':' + t + ':' + e.target.value));
  let r = await w.__scan(); const sl = r.fields.filter(f => f.type === 'range');
  ok(sl.length === 3, 'three sliders scanned: ' + sl.length);
  ok(sl.every(f => !f.existing && !f.existingValue), 'an untouched slider is not "already filled"');
  ok(JSON.stringify(sl[0].range) === '{"min":0,"max":30,"step":1}' && sl[1].range.max === 20 && sl[2].range.min === 1, 'limits are read: ' + JSON.stringify(sl.map(f => f.range)));
  ok(sl[0].required && !sl[2].required, 'required is kept');
  ok(!r.fields.some(f => /custom_number/.test(f.question)), 'the hidden number box of the widget is not a question');
  const item = (f, value, extra = {}) => ({ id: f.id, value, type: f.type, i: 0, question: f.question, options: [], recoverable: true, ...extra });
  let res = await w.__fill([item(sl[0], '8'), item(sl[1], '5 years')], w.location.href);
  ok(res[0] === 'Filled' && res[1] === 'Filled', 'both sliders filled: ' + JSON.stringify(res));
  ok(w.document.getElementById('r0').value === '8' && w.document.getElementById('r1').value === '5', 'the form holds 8 and 5');
  ok(seen.includes('r0:input:8') && seen.includes('r0:change:8') && seen.includes('r1:change:5'), 'the page is told (input and change)');
  ok(w.document.getElementById('t0').value === '', 'other fields untouched');
  r = await w.__scan(); let again = r.fields.filter(f => f.type === 'range');
  ok(again[0].existing && again[0].existingValue === '8' && again[1].existingValue === '5' && !again[2].existing, 'a moved slider reads as answered with its number');
  ok(replaceable(again[0]), 'an answered slider can be changed from the panel');
  res = await w.__fill([item(again[0], '12', { overwrite: true })], w.location.href);
  ok(res[0] === 'Filled' && w.document.getElementById('r0').value === '12', 'changing an answered slider works: ' + res[0]);
  res = await w.__fill([item(again[1], '35', { overwrite: true }), item(again[2], 'a lot')], w.location.href);
  ok(/Out of range.*0 to 20/.test(res[0]) && w.document.getElementById('r1').value === '5', 'a number outside the slider is refused, value kept: ' + res[0]);
  ok(/slider.*1 to 5/.test(res[1]) && w.document.getElementById('r2').value === '3', 'words without a number are refused: ' + res[1]);
  // Panel side: a draft becomes a number the slider takes.
  const f = { type: 'range', question: 'Years?', options: [], range: { min: 0, max: 30, step: 1 } };
  ok(normalizeAnswer({ value: '8' }, f).value === '8', 'draft "8" kept');
  ok(normalizeAnswer({ value: 8 }, f).value === '8', 'draft 8 (number) kept');
  ok(normalizeAnswer({ value: '10+ years' }, f).value === '10', 'draft "10+ years" → 10');
  const over = normalizeAnswer({ value: '35' }, f); ok(over.value === '30' && /35/.test(over.note) && /0 to 30/.test(over.note), 'draft above the top → the top, with a note: ' + over.note);
  const none = normalizeAnswer({ value: 'Extensive' }, f); ok(none.value === '' && /0 to 30/.test(none.note), 'draft without a number → no value, note: ' + none.note);
  ok(sliderValue({ range: { min: 0, max: 10, step: 0.5 } }, '2.6').value === '2.5', 'steps are respected (2.6 → 2.5)');
  ok(sliderValue({ type: 'text' }, '5') === null, 'not a slider → untouched');
  // The model is told the limits; the card names them.
  ok(/f\.range \? \{ type: 'number', min: f\.range\.min, max: f\.range\.max/.test(src), 'the request carries min and max');
  ok(/'slider, ' \+ f\.range\.min \+ ' to ' \+ f\.range\.max/.test(src), 'the card shows the limits');
  w.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
