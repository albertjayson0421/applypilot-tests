// v0.5.7: an upload box that is not named after a document, but whose own section says the site fills the application from the file
// (SmartRecruiters "Easy Apply": "Choose an option to autocomplete your application"), is the site's resume import and gets the resume.
// Uses the page snapshot of the report from 2026-12-19 (fixtures/smartrecruiters-sgs, edited to the state before any file was attached).
const fs = require('fs'); const path = require('path');
const { fn, page, scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const fx = path.join(__dirname, 'fixtures', 'smartrecruiters-sgs');
const html = fs.readFileSync(path.join(fx, 'form.html'), 'utf8'), url = JSON.parse(fs.readFileSync(path.join(fx, 'meta.json'), 'utf8')).url;
const att = { name: 'Testy_Sample_Resume.pdf', size: 4, type: 'application/pdf', lastModified: 1, base64: 'JVBERg==' };
(async () => {
  const w = page(html, url);
  w.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(w.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  w.eval('(' + fn('shadowDom') + ')()');
  const zones = [...w.document.querySelectorAll('spl-dropzone')]; const input = z => z.shadowRoot.querySelector('input[type=file]');
  const easy = zones.find(z => z.getAttribute('data-test') === 'apply-with-resume-container'), own = zones.find(z => z.getAttribute('data-test') === 'resume-upload');
  let pickers = 0, changes = [];
  for (const z of zones) {
    input(z).addEventListener('click', e => { if (!e.defaultPrevented) pickers++; });
    // Like the site: the uploaded file is listed in the Resume section (with a delete button) whichever box took it.
    input(z).addEventListener('change', e => { changes.push(z.getAttribute('data-test')); const n = e.target.files[0]?.name; if (!n || own.shadowRoot.querySelector('.c-spl-file-list')) return;
      own.shadowRoot.querySelector('.c-spl-dropzone-wrapper').insertAdjacentHTML('afterend', '<ul class="c-spl-file-list"><li><span class="c-spl-file-list-item-name">' + n + '</span><button type="button" aria-label="Delete file ' + n + '">x</button></li></ul>'); });
  }
  const scan = async () => w.eval('(' + fn('scanPage') + ')')(); const fill = async items => w.eval('(' + fn('fillPage') + ')')(items, url);
  const r = await scan();
  const im = r.fields.find(f => f.question.startsWith('Resume import — ')), res = r.fields.find(f => f.type === 'file' && /^Resume \*/.test(f.question)), img = r.fields.find(f => /profile image/i.test(f.question)), first = r.fields.find(f => /^First name/.test(f.question));
  ok(im?.question === 'Resume import — Easy Apply' && im.manual && !im.existing, 'the Easy Apply upload box is the resume import: ' + im?.question);
  ok(res && !res.existing && !res.question.startsWith('Resume import'), 'the form\'s own Resume upload stays a separate field');
  ok(img && !img.question.startsWith('Resume import'), 'the profile image upload is not an import');
  ok(r.fields.filter(f => f.question.startsWith('Resume import')).length === 1, 'exactly one import on the page');
  const item = (f, v, extra) => ({ id: f.id, value: v, type: f.type, i: r.fields.indexOf(f), question: f.question, options: [], manual: f.manual, recoverable: true, nth: 0, of: 1, ...extra });
  const out = await fill([item(im, att.name, { attachment: att }), item(first, 'Albert', { overwrite: true })]);
  console.log('run 1:', JSON.stringify(out));
  ok(out[0] === 'Filled', 'the import reports Filled: ' + out[0]);
  ok(input(easy).files[0]?.name === att.name && changes[0] === 'apply-with-resume-container', 'the file went into the Easy Apply box');
  ok(pickers === 0, 'no computer file dialog is opened: ' + pickers);
  ok(!w.document.querySelector('input[aria-label="Upload profile image"]').files.length, 'the profile image upload is left alone');
  ok(out[1] === 'Filled' && w.document.querySelector('#first-name-input').shadowRoot.querySelector('input').value === 'Albert', 'an approved answer filled in the same run is kept: ' + out[1]);
  const out2 = await fill([item(res, att.name, { attachment: att, own: true })]);
  console.log('run 2:', JSON.stringify(out2));
  ok(/^(Filled|Skipped existing file)$/.test(out2[0]), 'the Resume upload is filled, or already holds the file from the import: ' + out2[0]);
  const again = await scan();
  ok(again.fields.find(f => f.type === 'file' && /^Resume \*/.test(f.question))?.existing, 'a rescan reads the Resume section as attached');
  ok(again.fields.find(f => f.question.startsWith('Resume import — '))?.existing, 'and the import as done, so it is not run twice');
  w.close();

  // Wording decides, not the site: other boxes.
  const q = async h => (await scanHtml('<form novalidate>' + h + '<div><label for="n">Name</label><input id="n"></div><button type="submit">Send</button></form>')).fields.filter(f => f.type === 'file').map(f => f.question);
  const box = (title, text, accept = '.pdf,.docx') => '<section><h3>' + title + '</h3><p>' + text + '</p><div><label for="u">Choose a file</label><input type="file" id="u" accept="' + accept + '"></div></section>';
  let a = await q(box('Quick apply', 'Upload a file to prefill your application form.'));
  ok(a[0]?.startsWith('Resume import — '), '"prefill your application form" is an import: ' + a[0]);
  a = await q(box('Fast track', 'We will import your details from the document.'));
  ok(a[0]?.startsWith('Resume import — '), '"import your details" is an import: ' + a[0]);
  a = await q(box('Additional documents', 'Add anything else that supports your application.'));
  ok(a.length === 1 && !a[0].startsWith('Resume import'), 'a plain extra-documents box is not an import: ' + a[0]);
  a = await q(box('Portfolio', 'Upload a file to autofill your application.'));
  ok(a.length === 1 && !a[0].startsWith('Resume import'), 'a box named after another document is not an import: ' + a[0]);
  a = await q(box('Easy Apply', 'Choose an option to autocomplete your application.', '.png,.jpg'));
  ok(a.length === 1 && !a[0].startsWith('Resume import'), 'a box that takes only pictures is not an import: ' + a[0]);
  console.log(bad ? bad + ' FAILED' : 'import-box: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
