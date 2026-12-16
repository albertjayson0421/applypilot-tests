// v0.4.97 (Breezy): same-named fields under different headings are named by their heading; a date box is named by the text
// before it, not by a placeholder the browser never shows; a hidden error message is not a label; a tick box takes its own text.
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const job = `<li class="experience"><input placeholder="Company" type="text"><div class="form-divider"></div><input placeholder="Title" type="text"><div class="form-divider"></div><textarea placeholder="Summary"></textarea><div class="form-divider"></div><span class="date-label">Start date</span><input placeholder="Company" type="date"><div class="form-divider"></div><span class="date-label">End date</span><input placeholder="Company" type="date"><div class="form-divider"></div></li>`;
const HTML = `<form><div class="section"><h3><span>Phone Number</span></h3><input placeholder="Phone Number" type="text" name="cPhoneNumber">
<div class="error-container" data-ap-hidden=""><span>A phone number is required</span></div>
<ul class="options"><li class="option"><input type="checkbox" name="smsConsent"><span>By providing your phone number you agree to receive text messages.</span></li></ul></div>
<div class="section"><div class="section-header"><h3><span>Work History</span></h3></div><ul>${job}${job}</ul>
<input id="education_required" type="hidden"><div class="section-header"><h3><span>Education</span></h3></div>
<ul><li class="experience"><input placeholder="School" type="text"><div class="form-divider"></div><textarea placeholder="Summary"></textarea><div class="form-divider"></div><span class="date-label">Start date</span><input placeholder="Company" type="date"><div class="form-divider"></div><span class="date-label">End date</span><input placeholder="Company" type="date"></li></ul>
<input id="summary_required" type="hidden"><div class="section-header"><h3><span>Experience Summary</span></h3></div><textarea name="cSummary" placeholder=""></textarea></div>
<ul><li class="question"><div class="multiplechoice"><h3>Where did you hear about this job opportunity?<span class="required" title="Required">*</span></h3><ul class="options"><li class="option"><input type="checkbox" name="section_1_question_1"><span>A Recruiter sent me message on LinkedIn</span></li><li class="option"><input type="checkbox" name="section_1_question_1" checked><span>I was referred to apply directly</span></li><li class="option"><input type="checkbox" name="section_1_question_1"><span>Other</span></li></ul></div></li>
<li class="question"><div class="multiplechoice"><h3>What type of employment are you looking for?<span class="required">*</span></h3><ul class="options"><li class="option"><input type="checkbox" required name="section_1_question_8"><span>Full-Time</span></li><li class="option"><input type="checkbox" required name="section_1_question_8"><span>Part-Time</span></li></ul></div></li></ul></form>`;
(async () => {
  const w = page(HTML); const r = await w.eval('(' + fn('scanPage') + ')')();
  const q = r.fields.map(f => f.type + ': ' + f.question); console.log(q);
  ok(q.includes('textarea: Education — Summary'), 'the education summary is named by its heading');
  ok(q.includes('textarea: Work History — Summary (1 of 2)') && q.includes('textarea: Work History — Summary (2 of 2)'), 'work history summaries are named by their heading and number');
  ok(q.includes('date: Education — Start date') && q.includes('date: Education — End date') && q.includes('date: Work History — Start date (1 of 2)'), 'date boxes are named by the text before them and their heading');
  ok(!q.some(x => /^date: .*Company/.test(x)), 'no date box is named by its unseen placeholder');
  ok(q.includes('textarea: Experience Summary'), 'an unlabelled text area takes the heading before it, not its internal name');
  ok(q.some(x => /^checkbox: By providing your phone number/.test(x)) && !q.some(x => /A phone number is required/.test(x)), 'the tick box takes its own text, not a hidden error message');
  ok(q.includes('text: Company (1 of 2)') && q.includes('text: School') && q.includes('text: Phone Number'), 'other names are unchanged');
  const g = r.fields.filter(f => f.type === 'checkbox-group');
  ok(g.length === 2 && /^Where did you hear about this job opportunity\?/.test(g[0].question) && g[0].options.map(o => o.label).join('|') === 'A Recruiter sent me message on LinkedIn|I was referred to apply directly|Other', 'tick boxes beside plain text are one question with its options');
  ok(g[0].existingValue === '["1"]' && g[0].required && /^What type of employment/.test(g[1].question) && g[1].options.length === 2, 'the tick list keeps its ticked option and required mark');
  ok(!q.some(x => /section_1_question/.test(x)), 'no tick box is named by its internal name');
  const f = await w.eval('(' + fn('fillPage') + ')')([{ id: g[1].id, type: g[1].type, i: 0, question: g[1].question, options: g[1].options, value: '["0"]', manual: true, recoverable: true }], w.location.href);
  const boxes = [...w.document.querySelectorAll('[name=section_1_question_8]')].map(x => x.checked);
  console.log(JSON.stringify(f).slice(0, 300));
  ok(boxes[0] === true && boxes[1] === false, 'filling the tick list ticks only the chosen option');
  // v0.4.100 (Predictive Index): the list has an empty legend, one hidden option, and its question in the row before it
  { const opt = (t, hide) => `<div class="checkbox"><label${hide ? ' style="display:none" data-ap-hidden=""' : ''}><input type="checkbox" name="selfCheckbox" aria-label="${t}" value="${t}"><span title="${t}"><span>${t}</span></span></label></div>`;
    const w2 = page(`<form><div><div class="sv_row"><div class="sv_qstn"><div><div>Please read the list of words below and check those that you yourself believe <strong>really describe you as you are.</strong></div><div role="alert" style="display:none" data-ap-hidden=""></div></div></div></div>
<div class="sv_row"><div class="sv_qstn" role="group" aria-labelledby="missing_id"><div><fieldset><legend aria-label="selfCheckbox"></legend><div class="col">${opt('Social')}${opt('Neat')}</div><div class="col">${opt('Bold')}${opt('1212', true)}</div><div class="col">${opt('Firm')}</div></fieldset></div></div></div></div></form>`);
    const r2 = await w2.eval('(' + fn('scanPage') + ')')(); const f2 = r2.fields[0];
    console.log(r2.fields.map(f => [f.type, f.question, f.options.length]));
    ok(r2.fields.length === 1 && f2.type === 'checkbox-group' && /^Please read the list of words below .* really describe you as you are\.$/.test(f2.question), 'a list with no heading takes the text block before it, not a hidden option: ' + f2?.question);
    ok(f2.options.map(o => o.label).join('|') === 'Social|Neat|Bold|Firm', 'the hidden option is not offered'); }
  // v0.4.106 (Dover, MUI): a legend with only a zero-width space is not a label; an option's text is not the question
  { const box = (label, name) => `<div class="MuiBox-root"><div class="styles__FormLabel-x">${label}</div><div class="MuiFormControl-root"><div class="MuiInputBase-root"><input name="${name}" type="text"><fieldset aria-hidden="true" class="notched"><legend><span class="notranslate">\u200b</span></legend></fieldset></div></div></div>`;
    const radio = (n, v) => `<label class="MuiFormControlLabel-root"><span class="MuiRadio-root"><input name="${n}" required type="radio" value="${v}"></span><span class="MuiFormControlLabel-label">${v}</span></label>`;
    const w3 = page(`<form><div class="row">${box('First Name *', 'firstName')}${box('Last Name *', 'lastName')}</div>${box('LinkedIn Profile URL', 'linkedinUrl')}
<div class="MuiBox-root"><div class="css-l"><div class="styles__FormLabel-x">Are you legally authorized to work in the Philippines without visa sponsorship? *</div><div class="MuiFormControl-root"><div class="MuiFormGroup-root" role="radiogroup">${radio('q1', 'Yes')}${radio('q1', 'No')}</div></div></div></div>
<div class="MuiBox-root"><div class="css-l"><div class="styles__FormLabel-x">What is your notice period? *</div><div class="MuiFormControl-root"><div class="MuiFormGroup-root" role="radiogroup">${radio('q2', 'ASAP')}${radio('q2', '14 days')}</div></div></div></div></form>`);
    const r3 = await w3.eval('(' + fn('scanPage') + ')')(); const q3 = r3.fields.map(f => f.type + ': ' + f.question); console.log(q3);
    ok(q3.slice(0, 3).join('|') === 'text: First Name *|text: Last Name *|text: LinkedIn Profile URL', 'boxes take the visible label, not a zero-width legend');
    ok(q3.some(x => /^radio: Are you legally authorized to work in the Philippines/.test(x)) && q3.some(x => /^radio: What is your notice period\?/.test(x)), 'a choice question is named by its question, not its first option'); }
  process.exit(bad ? 1 : 0);
})();
