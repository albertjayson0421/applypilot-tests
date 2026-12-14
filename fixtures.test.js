// Regression corpus: every saved real-site form (fixtures/<name>/form.html) must still scan exactly as accepted
// in fixtures/<name>/expected.json. Add a site with add-fixture.js; accept an intended change with --accept.
// A fixture whose meta.json has "knownIssue" holds the correct result of an unfixed bug and reports TODO.
const fs = require('fs'); const path = require('path');
const { scanHtml, summary } = require('./lib/page');
const root = path.join(__dirname, 'fixtures');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const key = f => f.question + ' | ' + f.type;
const show = f => `${f.question} (${f.type}${f.required ? ', required' : ''}${f.existing ? ', existing' : ''}${f.manual ? ', manual' : ''}${f.options ? ', ' + f.options + ' options' : ''})`;
(async () => {
  const names = fs.existsSync(root) ? fs.readdirSync(root).filter(n => fs.existsSync(path.join(root, n, 'form.html'))).sort() : [];
  if (!names.length) console.log('(no fixtures yet)');
  for (const name of names) {
    const dir = path.join(root, name);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    const expected = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8'));
    let got;
    try { got = summary((await scanHtml(fs.readFileSync(path.join(dir, 'form.html'), 'utf8'), meta.url)).fields); }
    catch (e) { ok(false, `${name}: scan threw ${e.message}`); continue; }
    const diffs = [];
    const g = new Map(got.map(f => [key(f), f])), x = new Map(expected.map(f => [key(f), f]));
    for (const [k, f] of x) if (!g.has(k)) diffs.push('  missing now: ' + show(f));
    for (const [k, f] of g) if (!x.has(k)) diffs.push('  new now:     ' + show(f));
    for (const [k, f] of x) { const n = g.get(k); if (n && show(n) !== show(f)) diffs.push('  changed:     ' + show(f) + '  →  ' + show(n)); }
    if (!diffs.length && got.map(key).join() !== expected.map(key).join()) diffs.push('  field order changed');
    if (meta.knownIssue) {
      // expected.json holds the CORRECT result for a bug not fixed yet: report TODO, not FAIL, until it matches.
      console.log(diffs.length ? `TODO ${name}: known issue (${meta.knownIssue})` : `PASS ${name}: known issue now fixed; remove "knownIssue" from meta.json`);
    } else ok(!diffs.length, `${name}: ${got.length} fields as expected`);
    if (diffs.length) console.log(diffs.join('\n'));
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
