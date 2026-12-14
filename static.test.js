// Static checks: JS syntax, manifest JSON, version shown in the panel, and the two scanPage copies in panel.js.
// scanPage exists twice on purpose (top level, and nested inside fillPage because Chrome injects only the function it is given); they must stay identical.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = require('./ext');
let bad = 0;
const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };

for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) {
  let passed = true;
  try { execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); } catch { passed = false; }
  ok(passed, 'syntax ' + f);
}

let manifest = null;
try { manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')); } catch {}
ok(!!manifest, 'manifest.json is valid JSON');
const shown = (fs.readFileSync(path.join(root, 'panel.html'), 'utf8').match(/class="version">v([^<]+)</) || [])[1];
ok(!!manifest && shown === manifest.version, `panel header version (${shown}) matches manifest (${manifest && manifest.version})`);

const src = fs.readFileSync(path.join(root, 'panel.js'), 'utf8');
const starts = [...src.matchAll(/^async function scanPage\(/gm)].map(m => m.index);
const fillStart = src.search(/^async function fillPage\(/m);
ok(starts.length === 2 && starts[0] < fillStart && fillStart < starts[1], 'two scanPage copies (top level and inside fillPage)');
if (starts.length === 2) {
  const first = src.slice(starts[0], fillStart);
  const second = src.slice(starts[1], starts[1] + first.length);
  ok(first === second, 'scanPage copies are identical');
}
process.exit(bad ? 1 : 0);
