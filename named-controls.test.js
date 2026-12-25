// v0.4.78: controls whose own accessible name is useless or collides.
//  - JazzHR: checkbox lists whose inputs have different names and whose labels ("None", "Others") repeat across questions.
//  - BambooHR: upload with aria-label="file-input", dropdown buttons whose aria-label is "<label> <current value>".
const { scanHtml } = require('./lib/page');

const jazz = `<form><div class="job-form-fields">
<div class="form-group"> <label id="q1-label" for="q1" class="control-label">Which programming languages and tools do you have professional experience with? (Select all that apply):<i class="asterisk">*</i></label> <input type="hidden" name="resumator-questionnaire[3096069]" id="q1" class="resumator-questionnaire-checkbox-answer">
<label class="checkbox" for="resumator-checkbox-3096069-1"><input type="checkbox" id="resumator-checkbox-3096069-1" name="resumator-checkbox-3096069-1" value="None">None</label><label class="checkbox" for="resumator-checkbox-3096069-2"><input type="checkbox" id="resumator-checkbox-3096069-2" name="resumator-checkbox-3096069-2" value="Python" checked>Python</label><label class="checkbox" for="resumator-checkbox-3096069-3"><input type="checkbox" id="resumator-checkbox-3096069-3" name="resumator-checkbox-3096069-3" value="R">R</label><label class="checkbox" for="resumator-checkbox-3096069-6"><input type="checkbox" id="resumator-checkbox-3096069-6" name="resumator-checkbox-3096069-6" value="Others">Others</label> </div>
<div class="form-group"> <label id="q2-label" for="q2" class="control-label">Which NLP and AI frameworks have you worked with? (Select all that apply):<i class="asterisk">*</i></label> <input type="hidden" name="resumator-questionnaire[3096071]" id="q2" class="resumator-questionnaire-checkbox-answer">
<label class="checkbox" for="resumator-checkbox-3096071-1"><input type="checkbox" id="resumator-checkbox-3096071-1" name="resumator-checkbox-3096071-1" value="spaCy">spaCy</label><label class="checkbox" for="resumator-checkbox-3096071-6"><input type="checkbox" id="resumator-checkbox-3096071-6" name="resumator-checkbox-3096071-6" value="Others">Others</label><label class="checkbox" for="resumator-checkbox-3096071-7"><input type="checkbox" id="resumator-checkbox-3096071-7" name="resumator-checkbox-3096071-7" value="None">None</label> </div>
<div class="form-group"> <label for="sal" class="control-label">How much is your asking salary?<i class="asterisk">*</i></label> <input type="text" name="sal" id="sal"> </div>
</div></form>`;

const bamboo = `<form id="job-application-form">
<div class="MuiFormControl-root" data-fabric-component="SelectField InputWrapper"><div class="labelWrapper"><label class="MuiFormLabel-root Mui-required" for="fab-select89">State<span aria-hidden="true" class="MuiFormLabel-asterisk"> *</span></label></div><div class="root"><div class="fab-Select" data-fabric-component="Select"><div style="display: inline-block;"><div class="fab-SelectToggle__container"><button data-menu-id="fab-menu61" aria-expanded="false" aria-haspopup="listbox" aria-label="State –Select–" tabindex="0" aria-disabled="false" class="fab-SelectToggle" type="button"><div class="fab-SelectToggle__guts"><div class="fab-SelectToggle__placeholder">–Select–</div></div></button></div></div><select aria-hidden="true" class="chzn-ignore" id="fab-select89" name="state.value" readonly required tabindex="-1" data-ap-hidden><option value=""></option></select></div></div></div>
<div class="MuiFormControl-root" data-fabric-component="SelectField InputWrapper"><div class="labelWrapper"><label class="MuiFormLabel-root Mui-required" for="fab-select91">Country<span aria-hidden="true" class="MuiFormLabel-asterisk"> *</span></label></div><div class="root"><div class="fab-Select" data-fabric-component="Select"><div style="display: inline-block;"><div class="fab-SelectToggle__container"><button data-menu-id="fab-menu28" aria-expanded="false" aria-haspopup="listbox" aria-label="Country United States" tabindex="0" aria-disabled="false" class="fab-SelectToggle" type="button"><div class="fab-SelectToggle__guts"><div class="fab-SelectToggle__content">United States</div></div></button></div></div><select aria-hidden="true" class="chzn-ignore" id="fab-select91" name="countryId.value" readonly required tabindex="-1" data-ap-hidden><option value="1"></option></select></div></div></div>
<div class="Flex"><p class="root" data-fabric-component="BodyText">Resume*</p><div class="root" data-fabric-component="FileUpload"><div class="root" data-fabric-component="FileUploadInput"><div class="root" data-fabric-component="FileUploadToggle"><div class="Flex"><button type="button"><span>Choose File*</span></button><div class="Flex"><p>No file selected</p></div></div></div><input accept=".pdf,.doc,.docx" aria-invalid="false" aria-label="file-input" class="input" required tabindex="-1" type="file"></div><input name="resumeFileId" type="hidden"></div></div>
<div class="MuiFormControl-root"><div class="labelWrapper"><label for="referredBy">Who referred you for this position?</label></div><input id="referredBy" name="referredBy" type="text"></div>
</form>`;

(async () => {
  let bad = 0; const check = (ok, name) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) bad++; };
  const j = (await scanHtml(jazz)).fields;
  const g = j.filter(f => f.type === 'checkbox-group');
  check(g.length === 2, 'JazzHR: two checkbox lists become two grouped questions (got ' + j.map(f => f.type + ':' + f.question.slice(0, 25)).join(' | ') + ')');
  check(g[0] && /^Which programming languages/.test(g[0].question) && g[0].options.map(o => o.label).join() === 'None,Python,R,Others', 'JazzHR: first group carries its question and options');
  check(g[1] && /^Which NLP and AI frameworks/.test(g[1].question) && g[1].options.map(o => o.label).join() === 'spaCy,Others,None', 'JazzHR: second group carries its question and options');
  check(g[0] && g[0].existingValue === '["1"]', 'JazzHR: ticked option is read as existing');
  check(new Set(j.map(f => f.type + '|' + f.question)).size === j.length, 'JazzHR: no two cards share a name');
  check(!j.some(f => f.type === 'checkbox'), 'JazzHR: no loose single-option checkbox cards');
  check(j.some(f => /asking salary/.test(f.question)), 'JazzHR: following text question still scanned');

  const b = (await scanHtml(bamboo)).fields;
  const q = b.map(f => f.question);
  const st = b.find(f => /^State( \*)?$/.test(f.question)), co = b.find(f => /^Country( \*)?$/.test(f.question)), up = b.find(f => f.type === 'file');
  check(!!st && st.type === 'combobox' && !st.existing, 'BambooHR: dropdown named "State", not "State –Select–" (got ' + q.join(' | ') + ')');
  check(!!co && co.existing && co.existingValue === 'United States', 'BambooHR: dropdown named "Country" with its value kept separately');
  check(!!st && st.required && !!co && co.required, 'BambooHR: dropdowns are required (from the hidden native select)');
  check(!!up && /^Resume/.test(up.question) && up.required, 'BambooHR: upload named "Resume", not "file-input" (got ' + (up && up.question) + ')');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
