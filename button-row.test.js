// v0.5.16: "Scan form" and "Generate answers" each sit alone in a two-column .btn-row (the resume step is between them) and filled
// only the left half. A button alone in its row, or the only one not hidden, takes the whole row. jsdom has no layout: this checks the
// rule is in style.css and that its selector matches exactly the lone buttons.
const fs = require('fs'); const path = require('path');
const { JSDOM } = require('jsdom');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const css = fs.readFileSync(path.join(dir, 'style.css'), 'utf8');
const rule = css.match(/([^{}]+)\{grid-column:1\/-1\}/);
ok(rule && /\.btn-row/.test(rule[1]), 'style.css has a full-row rule for .btn-row buttons');
const sel = rule[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const d = new JSDOM(html).window.document;
const lone = (id) => d.getElementById(id).matches(sel);
ok(lone('scan') && lone('generate'), 'Scan form and Generate answers take the whole row');
ok(!lone('clear') && !lone('clearall') && !lone('jdscan'), 'buttons that share a row keep half of it');
d.getElementById('clearall').hidden = true;
ok(lone('clear'), 'a button whose partner is hidden takes the whole row');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
