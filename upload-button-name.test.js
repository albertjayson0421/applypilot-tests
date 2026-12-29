// v0.5.53 (report 2026-12-29, Webflow form): the button of an upload ("Browser a file") was taken for its question, so the CV box was not known as one.
const { scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const box = (above, button, { id = 'f1', attrs = 'role="button"', name = id } = {}) => `<section>${above ? `<div>${above}</div>` : ''}<div class="area"><div class="up"><div><div>Drag and drop the file here to upload or</div><input type="file" id="${id}" name="${name}"><label for="${id}" ${attrs}><div>${button}</div></label><div>File format must be a .pdf</div></div></div></div></section>`;
const name = async (html) => (await scanHtml('<form><p><label for="n">Name</label><input id="n"></p>' + html + '<button>Send</button></form>', 'https://jobs.example.com/apply')).fields.filter((f) => f.type === 'file').map((f) => f.question).join(' + ');
(async () => {
  for (const [html, want, why] of [
    [box('Upload your CV', 'Browser a file'), 'Upload your CV', 'the text above, not the button'],
    [box('Lebenslauf', 'Datei auswählen', { attrs: 'class="btn btn-primary"' }), 'Lebenslauf', 'a button in German, known by its class'],
    [box('Portfolio', 'Pick a file'), 'Portfolio', 'another kind of file keeps its own name'],
    [box('Documents', 'Your resume file'), 'Your resume file', 'a button that says which file it is'],
    [box('Documents', 'Other files'), 'Other files', 'a button that says something of its own'],
    [box('Upload your CV', 'Work sample file', { attrs: '' }), 'Work sample file', 'a label that is no button'],
    [box('', 'Browser a file', { id: 'x17' }), 'Browser a file', 'nothing else names it: the button, not the code'],
    [box('', 'Browser a file', { id: 'r', name: 'resume' }), 'resume', 'nothing else names it, but the code says resume'],
    // The input itself is not drawn: the box stays in the list.
    [box('', 'Upload a file', { id: 'x18' }).replace('type="file"', 'type="file" style="display:none"'), 'x18', 'a hidden input behind a button is still listed'],
    [box('Upload your CV', 'Browser a file', { id: 'x19' }).replace('type="file"', 'type="file" style="display:none"'), 'Upload your CV', 'a hidden input is named by the text above, too'],
  ]) { const got = await name(html); ok(got === want, `${why}: ${got}`); }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
