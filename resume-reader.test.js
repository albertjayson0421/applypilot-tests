// v0.5.14 (UKG report, 2026-12-20): the "Upload Resume" box above the UKG form is the site's resume reader ("You can use a resume to
// fill out your application faster"). It was scanned as the form's Resume field, auto-approved, and the site rewrote the form from the
// file (a job title in Address 2). It is now the resume import: filled only when approved, before the other answers.
const fs = require('fs'); const path = require('path');
const { scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(__dirname, 'snippets', 'ukg-resume-reader.html'), 'utf8');
(async () => {
  let r = await scanHtml(html, 'https://recruiting.example.com/TENANT/JobBoard/BOARD/OpportunityApply?opportunityId=JOB');
  const files = r.fields.filter(f => f.type === 'file');
  console.log(files.map(f => f.question + (f.manual ? ' (manual)' : '') + (f.existing ? ' (existing)' : '')).join(' | '));
  const im = files.find(f => f.question.startsWith('Resume import — '));
  ok(im && /Upload Resume/.test(im.question) && im.manual && !im.existing, 'the UKG resume reader is the resume import, approved only by the user: ' + im?.question);
  ok(files.filter(f => f.question.startsWith('Resume import')).length === 1, 'the Documents upload is not an import');
  ok(r.fields.some(f => /^Address 2/.test(f.question)) && r.fields.some(f => /^First Name/.test(f.question)), 'the form questions are still found');
  // A required resume upload stays the form's own Resume field, also when the site reads it (Rippling).
  r = await scanHtml(html.replace('<input type="file" name="file" class="hidden"', '<input type="file" name="file" required class="hidden"'), 'https://recruiting.example.com/apply');
  ok(!r.fields.some(f => f.question.startsWith('Resume import')), 'a required resume upload is not made an import');
  // A list next to the upload that is a form question (not saved files) keeps the box a plain upload.
  r = await scanHtml(html.replace('<option value="">Older CV.pdf</option>', '<option value="">Yes</option>'), 'https://recruiting.example.com/apply');
  ok(!r.fields.some(f => f.question.startsWith('Resume import')), 'a box sharing its section with another question is not an import');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
