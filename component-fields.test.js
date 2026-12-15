// v0.4.82 (Zoho Recruit report): component label attributes, "-None-" placeholders, dial-code picker beside a plain text phone box,
// free-text boxes with suggestions, radios inside a hidden popover, plural "resumes/CVs" upload wording.
const fs = require('fs'); const path = require('path'); const { fn, page, scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const fx = fs.readFileSync(path.join(__dirname, 'fixtures/zoho-eastwoodcleef/form.html'), 'utf8');
  const r = await scanHtml(fx, 'https://x.zohorecruit.com/jobs/Careers/1'); const q = r.fields.map(f => f.question); const by = t => r.fields.find(f => f.question === t);
  ok(q.includes('Salutation') && q.filter(x => /^First Name/.test(x)).length === 1, 'dropdown beside First Name is named Salutation (component label attribute)');
  ok(by('Salutation') && !by('Salutation').existing && by('Current Job Title') && !by('Current Job Title').existing, '"-None-" is a placeholder, not an existing answer');
  ok(q.includes('Mobile') && !q.includes('Unlabeled field') && !q.some(x => /^rec-form_/.test(x)), 'phone is one card named Mobile; the dial-code picker is not a separate card');
  ok(['Zip/Postal Code', 'City', 'State/Province'].every(x => q.includes(x)) && !q.includes('inputId') && !q.includes('value'), 'suggestion boxes are named from their component, not "inputId" / "value"');
  ok(q.includes('X (formerly Twitter)') && !q.includes('@') && q.includes('Skill Set'), 'a symbol-only label ("@") is skipped for the component name; Skill Set named');
  ok(by('Last Name *') && by('Last Name *').required && by('CAPTCHA *') && by('CAPTCHA *').required, 'required star from the row label is kept');
  ok(!q.includes('Choose skill proficiency'), 'radios in a hidden popover are not scanned');
  const up = await scanHtml('<form><p>Upload resumes/CVs in seconds with the autofill option.</p><div><input type="file" name="easy_file"></div></form>');
  ok(/resumes\/CVs/.test(up.fields[0].question), 'upload described as "resumes/CVs" keeps that name: ' + up.fields[0].question);
  ok(new RegExp(String.raw`\\b\(resumes\?\|résumés\?\|cvs\?\|curriculum vitae\)\\b`).test(fs.readFileSync(path.join(require('./ext'), 'panel.js'), 'utf8')), 'resume wording accepts plurals');
  // Free-text box with suggestions: no single suggestion matches -> typed text stays when the site keeps it.
  const html = `<form><my-field x-label="Zip"><div role="combobox" aria-controls="lb" aria-expanded="false"><input type="text" id="z"></div></my-field><ul id="lb" role="listbox"></ul>
   <my-field x-label="Town"><div role="combobox" aria-controls="lb2" aria-expanded="false"><input type="text" id="t"></div></my-field><ul id="lb2" role="listbox"></ul></form>`;
  const w = page(html); const d = w.document;
  d.getElementById('z').addEventListener('input', e => { d.getElementById('lb').innerHTML = e.target.value ? '<li role="option">Porac - 2008</li><li role="option">Darlington - 2008</li>' : ''; });
  d.getElementById('t').addEventListener('input', e => { d.getElementById('lb2').innerHTML = e.target.value ? '<li role="option">Porac</li><li role="option">Porac Norte</li>' : ''; });
  d.getElementById('lb2').addEventListener('click', e => { if (e.target.matches('[role=option]')) { d.getElementById('t').value = e.target.textContent; d.getElementById('lb2').innerHTML = ''; } });
  const s = await w.eval('(' + fn('scanPage') + ')')(); const item = (f, value) => ({ id: f.id, value, type: f.type, i: s.fields.indexOf(f), question: f.question, options: f.options, manual: false, recoverable: true });
  ok(s.fields.map(f => f.question + ':' + f.type).join() === 'Zip:combobox,Town:combobox', 'component label used for both boxes: ' + s.fields.map(f => f.question + ':' + f.type).join());
  const res = await w.eval('(' + fn('fillPage') + ')')([item(s.fields[0], '2008'), item(s.fields[1], 'Porac')], w.location.href);
  ok(d.getElementById('z').value === '2008' && /^Filled/.test(res[0].status || res[0].result || res[0]), 'ambiguous suggestions: the answer stays as typed text and counts as filled: ' + JSON.stringify(res[0].status || res[0]));
  ok(d.getElementById('t').value === 'Porac' && /^Filled/.test(res[1].status || res[1].result || res[1]), 'exact suggestion is still picked: ' + JSON.stringify(res[1].status || res[1]));
  // Dial-code-only picker beside a plain text box.
  const ph = page('<form><label>Mobile</label><div><div role="combobox" aria-haspopup="listbox" tabindex="0"><span>(+60)</span></div><input type="text" name="m"></div><label for="n">Name</label><input id="n"></form>');
  const ps = await ph.eval('(' + fn('scanPage') + ')')();
  ok(ps.fields.length === 2 && ps.fields[0].type === 'text', 'dial-code picker + plain text box is one phone field: ' + ps.fields.map(f => f.question + ':' + f.type).join());
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
