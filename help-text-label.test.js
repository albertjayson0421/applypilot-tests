// v0.5.38: help text just before a box is not the question when the field's own label sits one level higher.
// Ashby (Hire Hangar): <label for="_systemfield_location"> (no element has that id), then the description, then the
// combobox input inside its own container. The question is the label, not "Please choose the country…".
const { scanHtml } = require('./lib/page');

const ashby = `<form>
<div class="_fieldEntry_1jxsh_28 ashby-application-form-field-entry" data-field-path="_systemfield_location"><label class="_heading_f7cvd_52 _required_f7cvd_91 _label_1jxsh_42 ashby-application-form-question-title" for="_systemfield_location">What country will you be located in?</label><div class="_description_1jxsh_48 ashby-application-form-question-description"><p>Please choose the country you will spend more than 50% of your time in while working remotely. </p></div><div class="_inputContainer_6x934_28"><input class="_input_6x934_28 ashby-application-form-input-autocomplete" placeholder="Start typing..." aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" role="combobox"><button class="_container_pjyt6_1 _toggleButton_6x934_32" type="button"><svg viewBox="0 0 640 640"></svg></button></div></div>
<div class="_fieldEntry_1jxsh_28 ashby-application-form-field-entry"><label class="_heading_f7cvd_52 ashby-application-form-question-title" for="sal">What is your expected monthly salary in USD?</label><div class="_description_1jxsh_48 ashby-application-form-question-description"><p>Please be aware that the compensation you specify will be shared with our clients.</p></div><input placeholder="Type here..." name="sal" id="sal" type="number"></div>
</form>`;

// Text before a box that is not help text is still used, as before.
const plain = `<form><div class="row"><div class="q">Start date</div><div class="box"><input type="text" name="x1"></div></div>
<div class="row"><div class="field-help">Only help text, no label anywhere</div><div class="box"><input type="text" name="x2"></div></div></form>`;

(async () => {
  let bad = 0; const check = (ok, name) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) bad++; };
  const a = (await scanHtml(ashby)).fields;
  const q = a.map((f) => f.question);
  check(a.some((f) => f.type === 'combobox' && f.question === 'What country will you be located in?'), 'Ashby: combobox question is its label (got ' + q.join(' | ') + ')');
  check(!q.some((t) => /^Please choose the country/.test(t)), 'Ashby: help text is not the question');
  check(q.some((t) => /^What is your expected monthly salary/.test(t)), 'Ashby: labelled number box unchanged');

  const p = (await scanHtml(plain)).fields.map((f) => f.question);
  check(p.includes('Start date'), 'text before a box is still its question (got ' + p.join(' | ') + ')');
  check(p.includes('Only help text, no label anywhere'), 'help text is used when there is nothing better');
  process.exit(bad ? 1 : 0);
})();
