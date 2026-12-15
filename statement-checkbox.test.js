// v0.4.94: a lone checkbox under a statement (JazzHR "I certify that … [ ] I acknowledge.") is named by the statement.
// A checkbox that is its own question, and a tick list, keep their names.
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const HTML = `<form>
<div class="form-group"><label for="h1" class="control-label">I certify that the information provided is true and complete.<i>*</i></label><input type="hidden" id="h1"><label class="checkbox" for="c1"><input type="checkbox" id="c1" value="I acknowledge.">I acknowledge.</label></div>
<div class="form-group"><label for="c2"><input type="checkbox" id="c2"> Send me job alerts</label></div>
<div class="form-group"><label for="h3" class="control-label">Describe your setup<i>*</i></label><input type="hidden" id="h3"><label class="checkbox" for="a1"><input type="checkbox" id="a1" value="Laptop">Laptop</label><label class="checkbox" for="a2"><input type="checkbox" id="a2" value="Desktop">Desktop</label></div>
<div class="form-group"><label for="t">City</label><input id="t"><label for="c4"><input type="checkbox" id="c4"> Remote only</label></div>
</form>`;
(async () => {
  const w = page(HTML); const r = await w.eval('(' + fn('scanPage') + ')')();
  const q = r.fields.map(f => f.type + ': ' + f.question); console.log(q);
  ok(q.includes('checkbox: I certify that the information provided is true and complete. — I acknowledge.*'), 'statement plus tick label is the question');
  ok(r.fields.find(f => /I certify/.test(f.question)).required === true, 'the statement\'s required mark makes the checkbox required');
  ok(q.includes('checkbox: Send me job alerts'), 'a checkbox that is its own question keeps its name');
  ok(q.some(x => /^checkbox-group: Describe your setup/.test(x)), 'a tick list keeps its name');
  ok(q.includes('checkbox: Remote only'), 'a checkbox beside another field does not take that field\'s label');
  process.exit(bad ? 1 : 0);
})();
