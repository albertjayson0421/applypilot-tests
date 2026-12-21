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
ok(lone('scan'), 'Scan form takes the whole row');
// v0.5.30: Generate answers and Generate & Fill share a row.
ok(d.getElementById('generate').nextElementSibling === d.getElementById('generatefill') && !lone('generate') && !lone('generatefill') && d.getElementById('generatefillhelp'), 'Generate answers and Generate & Fill all answers share one row; the help text stays');
ok(!lone('grant') && !lone('clearall'), 'buttons that share a row keep half of it');
// v0.5.29: Clear All sits next to Grant site access, Scan job description is under the text boxes, Clear JD is gone.
ok(!d.getElementById('clear') && d.getElementById('grant').nextElementSibling === d.getElementById('clearall') && lone('jdscan') && (d.getElementById('jobPrompt').compareDocumentPosition(d.getElementById('jdscan')) & 4), 'Apply: Clear All next to Grant site access, Scan job description below the boxes, no Clear JD');
// v0.5.27: Job Finder's Clear all sits next to Grant site access, at the top of the tab.
{ const g = d.getElementById('findergrant'), c = d.getElementById('finderclear');
  ok(g.parentElement.classList.contains('btn-row') && g.nextElementSibling === c && !c.matches(sel) && !c.closest('.report-row'), 'Job Finder: Clear all is next to Grant site access, half a row each');
  ok(d.getElementById('finder').querySelectorAll('#finderclear').length === 1 && /Empties Job Finder/.test(c.title), 'one Clear all button, with its explanation as a tooltip'); }
d.getElementById('clearall').hidden = true;
ok(lone('grant'), 'a button whose partner is hidden takes the whole row');
// v0.5.17: a heading inside a panel has space above it; help under a narrow button starts on its own line.
ok(/(^|\})\s*h3:not\(:first-child\)\{margin-top:\d+px\}/m.test(css) && d.querySelector('.btn-row:has(#removeResume)+small') && d.querySelector('h3:not(:first-child)'), 'Profile headings get space above them');
ok(/(^|\})\s*button\+small\{display:block/m.test(css) && /(^|\})\s*\.btn-row\+small\{display:block/m.test(css) && d.querySelector('.btn-row:has(#removeCover)+small'), 'help under a Remove button is on its own line');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
