// Runs every tests/*.test.js file in its own Node process and prints a summary.
// The live check (live-greenhouse.js) needs network and Chrome; run it with `npm run test:live`.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort();
const only = process.argv[2];
let failed = 0;
for (const f of files.filter(f => !only || f.includes(only))) {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 120000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = (out.match(/^PASS/gm) || []).length;
  const fail = (out.match(/^FAIL/gm) || []).length;
  const todo = (out.match(/^TODO/gm) || []).length;
  const okRun = r.status === 0 && fail === 0;
  if (!okRun) failed++;
  console.log(`${okRun ? 'ok  ' : 'FAIL'} ${f.padEnd(26)} ${pass} passed${fail ? ', ' + fail + ' failed' : ''}${todo ? ', ' + todo + ' known issue(s)' : ''}`);
  if (todo) console.log(out.split('\n').filter(l => /^TODO/.test(l)).map(l => '     ' + l).join('\n'));
  if (!okRun) console.log(out.split('\n').filter(l => /^FAIL|ERR|Error/.test(l)).map(l => '     ' + l).join('\n'));
}
console.log(failed ? `\n${failed} test file(s) failed` : '\nAll tests passed');
process.exit(failed ? 1 : 0);
