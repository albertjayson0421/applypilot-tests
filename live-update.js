// Live check (network): the updater of update.js against the real GitHub repository, writing into a throw-away folder in memory.
// Pretends an old version (0.0.1) is installed. Usage: node live-update.js
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const U = vm.runInNewContext(fs.readFileSync(path.join(dir, 'update.js'), 'utf8') + '\nApplyPilotUpdate', { TextDecoder, Date, encodeURIComponent, JSON, Math, Number, String, Array, Map, Error });
const mem = (files, log, pre = '') => ({ name: 'mem',
  async getFileHandle(n, o) { if (!(pre + n in files) && !o?.create) throw Error('missing'); return { getFile: async () => ({ text: async () => Buffer.from(files[pre + n]).toString('utf8') }), createWritable: async () => { let d; return { write: async b => { d = Buffer.from(b); }, close: async () => { files[pre + n] = d; log.push(pre + n); } }; } }; },
  async getDirectoryHandle(n) { return mem(files, log, pre + n + '/'); } });
(async () => {
  const l = await U.latest(fetch, '0.0.1');
  console.log('GitHub has v' + l.version + ' · notes ' + l.notes.length + ' chars');
  ok(l.newer && /^\d+\.\d+\.\d+$/.test(l.version), 'the version on GitHub is read');
  ok(/^### v/.test(l.notes), 'the change log is read');
  const files = { 'manifest.json': Buffer.from(JSON.stringify({ name: 'ApplyPilot AI', version: '0.0.1' })) }, log = [];
  const r = await U.apply(mem(files, log), fetch, '0.0.1');
  console.log('written:', log.join(', '));
  ok(r.written === log.length && r.written >= 10 && log[log.length - 1] === 'manifest.json', 'all files are downloaded and written, manifest.json last: ' + r.written);
  ok(JSON.parse(files['manifest.json']).version === l.version, 'the folder now holds v' + l.version);
  ok(['panel.js', 'panel.html', 'style.css', 'background.js', 'icons/icon128.png'].every(p => files[p]?.length > 100), 'the main files and the icons are there');
  ok(files['icons/icon128.png'].slice(1, 4).toString() === 'PNG', 'pictures arrive unchanged');
  ok(!log.some(p => p.startsWith('.')), 'no hidden repository file is written');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
