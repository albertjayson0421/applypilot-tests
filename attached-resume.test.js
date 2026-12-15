// v0.4.65: (1) a combobox that names its listbox in both aria-controls and aria-owns must not see every option twice;
// (2) once the site shows an attached resume, the resume field and the site's "Import resume" button scan as existing and are not re-run.
const { fn, page } = require('./lib/page');
const html = `<form>
<div class="autofill"><button type="button" aria-haspopup="true" aria-expanded="false" id="imp"><span>Import resume from</span></button></div>
<div class="f"><span id="r_label">Resume</span><div data-role="dropzone">
  <section><div data-id="filename"><span>My Resume En</span><span>gineer.pdf</span></div><div role="menu"><button type="button" aria-label="delete My Resume Engineer.pdf"></button></div></section>
  <div><label tabindex="0" role="button" for="rf" id="rd">Replace file</label> <span>or drag and drop here</span></div>
  <input type="file" id="rf" aria-labelledby="r_label rd" accept=".pdf,.doc"></div></div>
<div class="f"><span id="c_label">Cover letter file</span><div data-role="dropzone">
  <div><label tabindex="0" role="button" for="cf" id="cd">Upload a file</label> <span>or drag and drop here (.pdf, .doc)</span></div>
  <input type="file" id="cf" aria-labelledby="c_label cd" accept=".pdf,.doc"></div></div>
<div class="f"><span id="y_label">How many years of experience?</span>
  <div data-input-type="select"><label><input id="y" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-owns="y_list" aria-controls="y_list" aria-labelledby="y_label" placeholder="Select an option…" type="text" readonly></label><div id="slot"></div></div></div>
</form>`;
(async () => {
  const w = page(html, 'https://apply.example.com/j/1/apply/');
  const d = w.document, y = d.getElementById('y'), slot = d.getElementById('slot');
  let imports = 0; d.getElementById('imp').addEventListener('click', () => imports++);
  const close = () => { slot.innerHTML = ''; y.setAttribute('aria-expanded', 'false'); };
  const open = () => { if (slot.firstChild) return; slot.innerHTML = '<ul role="listbox" id="y_list">' + ['1-2 years', '3-5 years', '6-8 years'].map(t => `<li role="option"><span data-role="option-label">${t}</span></li>`).join('') + '</ul>'; y.setAttribute('aria-expanded', 'true');
    slot.querySelectorAll('[role=option]').forEach(o => o.addEventListener('click', () => { y.value = o.textContent; close(); })); };
  y.addEventListener('keydown', e => { if (e.key === 'ArrowDown') open(); if (e.key === 'Escape') close(); });
  y.addEventListener('click', () => slot.firstChild ? close() : open());
  const scan = w.eval('(' + fn('scanPage') + ')'), fill = w.eval('(' + fn('fillPage') + ')');
  const s = (await scan()).fields; const by = re => s.find(f => re.test(f.question));
  const resume = by(/^Resume$/), cover = by(/Cover letter/), imp = by(/^Resume import/), years = by(/How many years/);
  const pdf = { name: 'Other.pdf', type: 'application/pdf', size: 4, base64: Buffer.from('%PDF').toString('base64'), lastModified: 1 };
  // A stale panel scan (taken before the resume was attached) still asks for the import: the fill must skip it.
  const res = await fill([
    { id: imp.id, value: 'Other.pdf', type: 'file', i: 0, question: imp.question, options: [], manual: true, attachment: pdf, recoverable: true },
    { id: years.id, value: '6-8 years', type: 'combobox', i: 1, question: years.question, options: years.options, manual: false, recoverable: true }], w.location.href);
  const checks = [
    [!!resume, 'attached resume field is labelled "Resume", not "Replace file"'],
    [resume?.existing === true && /Engineer\.pdf$/.test(resume.existingValue || ''), 'resume field with a shown file name + delete control scans as existing (' + resume?.existingValue + ')'],
    [cover && cover.existing === false, 'empty upload zone with an accepted-types hint is not existing'],
    [imp?.existing === true, 'site resume-import button scans as existing when a resume is attached'],
    [years?.options.length === 3, 'combobox options scanned once each'],
    [res[0] === 'Skipped existing file' && imports === 0, 'fill does not re-run the resume import (' + res[0] + ', clicks ' + imports + ')'],
    [res[1] === 'Filled' && y.value === '6-8 years', 'combobox with the same id in aria-controls and aria-owns fills (' + res[1] + ')'],
  ];
  let bad = 0; for (const [ok, m] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) bad++; }
  console.log(bad ? bad + ' failed' : checks.length + ' passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
