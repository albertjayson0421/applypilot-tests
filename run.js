// Runs every tests/*.test.js file in its own Node process and prints a summary.
//   node run.js                 one file after another
//   node run.js submit          only files with "submit" in their name
//   node run.js --lanes=3       files that start neither a server nor a browser run three at a time; the others still one after another
//   node run.js --out=<folder>  also keeps the output of each file there; files that passed there already are not run again
// The live check (live-greenhouse.js) needs network and Chrome; run it with `npm run test:live`.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const args = process.argv.slice(2), option = (name) => (args.find(a => a.startsWith('--' + name + '=')) || '').split('=').slice(1).join('=');
const lanes = Math.min(6, Number(option('lanes')) || 1), out = option('out'), only = args.find(a => !a.startsWith('--'));
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!only || f.includes(only))).sort();
const alone = f => lanes === 1 || /chrome-panel|puppeteer|createServer|\.launch\(/.test(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const kept = f => path.join(out, f + '.txt'), passedBefore = f => out && fs.existsSync(kept(f)) && /^ok /m.test(fs.readFileSync(kept(f), 'utf8').split('\n')[0]);
if (out) fs.mkdirSync(out, { recursive: true });
const t0 = Date.now(), failed = []; let checks = 0;
const runFile = f => new Promise(done => {
  const start = Date.now(), p = spawn(process.execPath, [path.join(__dirname, f)], { cwd: __dirname }); let text = '';
  const timer = setTimeout(() => { text += '\nERR no end after 300 s'; p.kill(); }, 300000);
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', d => { text += d; });
  p.on('close', code => {
    clearTimeout(timer);
    const count = re => (text.match(re) || []).length, pass = count(/^PASS/gm), fail = count(/^FAIL/gm), todo = count(/^TODO/gm);
    const okRun = code === 0 && fail === 0; if (!okRun) failed.push(f); checks += pass;
    const line = `${okRun ? 'ok  ' : 'FAIL'} ${f.padEnd(30)} ${pass} passed${fail ? ', ' + fail + ' failed' : ''}${todo ? ', ' + todo + ' known issue(s)' : ''}  ${Math.round((Date.now() - start) / 1000)} s`;
    const some = re => text.split('\n').filter(l => re.test(l)).map(l => '     ' + l).join('\n');
    console.log(line + (todo ? '\n' + some(/^TODO/) : '') + (okRun ? '' : '\n' + some(/^FAIL|ERR|Error/)));
    if (out) fs.writeFileSync(kept(f), line + '\n' + text);
    done();
  });
});
(async () => {
  const todo = files.filter(f => !passedBefore(f)), lane = async list => { for (let f; (f = list.shift());) await runFile(f); };
  const light = todo.filter(f => !alone(f)), heavy = todo.filter(alone);
  await Promise.all(Array.from({ length: lanes }, () => lane(light))); await lane(heavy);
  console.log(`\n${todo.length} file(s), ${checks} checks passed, ${Math.round((Date.now() - t0) / 1000)} s` + (todo.length < files.length ? ` (${files.length - todo.length} passed before)` : ''));
  console.log(failed.length ? `${failed.length} test file(s) failed: ${failed.join(', ')}` : 'All tests passed');
  process.exit(failed.length ? 1 : 0);
})();
