// v0.5.42: Typeform (topflightapps) "Which role are you applying to?*" is a button that opens a dialog, showing
// "Type or select an option"; its label's for= names an input that exists only while the dialog is open. Scan found 0 fields.
// Also: a batch answer whose JSON has a real line break or a stray quote, or is one object, was lost as "Invalid batch JSON".
const { scanHtml, source } = require('./lib/page');

const typeform = `<div data-qa="blocktype-dropdown" class="sc-imWYAI"><div id="b9" data-qa-block="true" tabindex="-1" class="iSslRh"><div class="qYuej">
<div aria-hidden="true" style="position:absolute"></div>
<div class="FNHVH"><div class="kWbUGp"><div class="dudKmf"><div class="ehRNjS"><span id="b9-prefix" aria-label="Question 9 of 12" data-qa="question-header-counter">9</span></div></div></div>
<label id="b9-title" data-qa="block-title" for="dropdown-b9-x"><span>Which role are you applying to?</span><span aria-label="This question is required.">*</span></label></div>
<div class="hYImnO dtpzom"><div class="jiBGNV"><div class="bAaIFS"><div class="eIKuax"><button data-selected="false" data-qa="combobox-trigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="radix-:re:" data-state="closed">Type or select an option</button><div class="hotJcC"><svg></svg></div></div></div></div></div>
<div class="jEACwC"><div data-qa-button-visible="true"><button kind="primary" aria-label="OK Next question"><span>OK</span></button></div></div>
</div></div></div>`;

(async () => {
  let bad = 0; const check = (ok, name) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) bad++; };
  const f = (await scanHtml(typeform)).fields;
  const q = f.map((x) => x.type + ':' + x.question);
  const d = f.find((x) => x.type === 'combobox');
  check(!!d, 'Typeform dropdown trigger is found (got ' + q.join(' | ') + ')');
  check(d && /^Which role are you applying to\?\s*\*?$/.test(d.question), 'its question is the label, without the counter "9"');
  check(d && d.required, 'it is required (the * in its label)');
  check(d && !d.existing, '"Type or select an option" is no value');

  // Review: a * beside the label (not inside it) still makes the field required.
  const star = typeform.replace('<span aria-label="This question is required.">*</span></label>', '</label><span aria-label="This question is required.">*</span>');
  const s2 = (await scanHtml(star)).fields.find((x) => x.type === 'combobox');
  check(s2 && s2.required && /^Which role are you applying to\?/.test(s2.question), 'a * beside the label keeps the field required (' + (s2 && s2.question) + ')');

  // Batch JSON repair: run the parsing block of generate on sample model answers.
  const src = source();
  const t = require('fs').readFileSync(require('path').join(require('../ApplyPilot-tests/ext'), 'tailor.js'), 'utf8');
  const a = src.indexOf("const raw = result.trim()"), b = src.indexOf("if (Array.isArray(parsed?.answers))", a);
  const parse = new Function('result', t + '\nlet parsed;\n' + src.slice(a, b) + '\nreturn parsed;');
  const one = parse('{"id":"x","answer":"Yes.\nI worked at an agency \"Azumo\" for 3 years."}');
  check(one && /agency "Azumo"/.test(one.answer), 'one object with a line break and stray quotes is read');
  const list = parse('Here you go:\n[{"id":"a","answer":"Line one\nLine two"},]');
  check(Array.isArray(list) && list[0].answer === 'Line one\nLine two', 'a list with a line break and a trailing comma is read');
  check(Array.isArray(parse('[{"id":"a","answer":"ok"}]')), 'valid JSON unchanged');
  // Review: an array inside one broken answer object is not the batch list.
  const cg = parse('{"id":"4","value":["English"],"note":"line1\n line2"}');
  check(cg && !Array.isArray(cg) && cg.id === '4' && cg.value[0] === 'English', 'a broken single answer holding an array is repaired as the object, not read as the array');
  let threw = ''; try { parse('no json here'); } catch (e) { threw = e.message; }
  check(threw === 'Invalid batch JSON', 'text with no JSON still reports Invalid batch JSON');
  process.exit(bad ? 1 : 0);
})();
