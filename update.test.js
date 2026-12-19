// v0.5.8: update from GitHub. The logic of update.js is run here with a made-up GitHub and a made-up folder:
// version compare, what is offered, folder check, download-then-write order, and that nothing is written when something is wrong.
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const U = vm.runInNewContext(fs.readFileSync(path.join(dir, 'update.js'), 'utf8') + '\nApplyPilotUpdate', { TextDecoder, Date, encodeURIComponent, JSON, Math, Number, String, Array, Map, Error });
const enc = s => new TextEncoder().encode(s).buffer;
// A folder that works like the browser's folder handle and records every write.
const folder = (files, log = []) => ({ name: 'ApplyPilot', files, log,
  async getFileHandle(n, o) { if (!(n in files) && !o?.create) throw Object.assign(Error('missing'), { name: 'NotFoundError' }); return { getFile: async () => ({ text: async () => Buffer.from(files[n] || '').toString('utf8') }), createWritable: async () => { let d; return { write: async b => { d = Buffer.from(b); }, close: async () => { files[n] = d; log.push(n); } }; } }; },
  async getDirectoryHandle(n) { files[n + '/'] = files[n + '/'] || {}; const sub = folder(files[n + '/'], []); const g = sub.getFileHandle; sub.getFileHandle = async (x, o) => { const h = await g(x, o); const c = h.createWritable; h.createWritable = async () => { const w = await c(); const cl = w.close; w.close = async () => { await cl(); log.push(n + '/' + x); }; return w; }; return h; }; return sub; } });
const man = v => JSON.stringify({ manifest_version: 3, name: 'ApplyPilot AI', version: v });
// A GitHub with one commit.
const github = (repo, opt = {}) => { const calls = []; const f = async url => { calls.push(url); const res = (status, body) => ({ ok: status === 200, status, json: async () => JSON.parse(Buffer.from(body).toString()), text: async () => Buffer.from(body).toString(), arrayBuffer: async () => body });
    if (opt.down) throw Error('offline');
    if (url.includes('api.github.com')) return opt.limit ? res(403, enc('{}')) : res(200, enc(JSON.stringify({ sha: 'abc123', truncated: !!opt.truncated, tree: Object.keys(repo).map(p => ({ path: p, type: 'blob', size: opt.badSize === p ? 5 : Buffer.from(repo[p]).length })).concat([{ path: 'icons', type: 'tree' }]) })));
    const m = url.match(/raw\.githubusercontent\.com\/albertjayson0421\/applypilot-ai\/(main|abc123)\/([^?]+)/); const p = m && decodeURIComponent(m[2]);
    return p && p in repo ? res(200, enc(repo[p])) : res(404, enc('')); }; f.calls = calls; return f; };
const LOG = '# Changes\n\n### v0.5.6\n- sliders\n\n### v0.5.7\n- import box\n\n### v0.5.8\n- updates\n';
const REPO = v => ({ 'manifest.json': man(v), 'panel.js': '// new panel ' + v, 'panel.html': '<html>' + v, 'icons/icon16.png': 'PNG' + v, 'CHANGELOG.md': LOG, '.gitignore': 'x', 'README.md': 'r' });
(async () => {
  ok(U.newer('0.5.8', '0.5.7') && U.newer('0.5.10', '0.5.9') && U.newer('0.6.0', '0.5.124') && U.newer('1.0', '0.9.9'), 'a higher number is newer, compared part by part');
  ok(!U.newer('0.5.7', '0.5.7') && !U.newer('0.5.6', '0.5.7') && !U.newer('abc', '0.5.7') && !U.newer('', '0.5.7') && !U.newer('0.5.8-beta', '0.5.7'), 'same, older or unreadable is not newer');
  let l = await U.latest(github(REPO('0.5.8')), '0.5.6');
  ok(l.newer && l.version === '0.5.8', 'a newer version on GitHub is offered');
  ok(/v0\.5\.8[\s\S]*v0\.5\.7/.test(l.notes) && !/v0\.5\.6/.test(l.notes), 'with the changes since the installed version, newest first: ' + JSON.stringify(l.notes.slice(0, 60)));
  l = await U.latest(github(REPO('0.5.8')), '0.5.8');
  ok(!l.newer && !l.notes, 'the same version is not offered');
  const fails = async (p, re, n) => { try { await p; ok(false, n + ' (no error)'); } catch (e) { ok(re.test(e.message), n + ': ' + e.message); } };
  await fails(U.latest(github({}, { down: true }), '0.5.6'), /could not be reached/, 'no internet is said plainly');
  await fails(U.latest(github({ 'manifest.json': JSON.stringify({ name: 'Other', version: '9.0.0' }) }), '0.5.6'), /valid ApplyPilot/, 'another project is refused');
  // update into the folder
  let d = folder({ 'manifest.json': man('0.5.6'), 'panel.js': '// old', 'mine.txt': 'keep' }); let g = github(REPO('0.5.8')); const steps = [];
  let r = await U.apply(d, g, '0.5.6', t => steps.push(t));
  ok(r.version === '0.5.8' && r.written === 6, 'the files are written: ' + JSON.stringify(r));
  ok(JSON.parse(d.files['manifest.json']).version === '0.5.8' && String(d.files['panel.js']) === '// new panel 0.5.8' && String(d.files['icons/']['icon16.png']) === 'PNG0.5.8', 'the folder holds the new version, sub-folders included');
  ok(d.log[d.log.length - 1] === 'manifest.json' && d.log.length === 6, 'manifest.json is written last: ' + d.log.join(', '));
  ok(d.files['mine.txt'] === 'keep' && !('.gitignore' in d.files), 'other files in the folder are kept and hidden repository files are not copied');
  ok(g.calls.filter(u => u.includes('raw.')).every(u => u.includes('/abc123/')), 'every file comes from the same commit');
  ok(steps.some(s => /^Downloading 1 of 6/.test(s)) && steps.some(s => /^Writing 6 of 6/.test(s)) && steps.findIndex(s => /^Writing/.test(s)) > steps.map(s => /^Downloading/.test(s)).lastIndexOf(true), 'everything is downloaded before the first write');
  d = folder({ 'manifest.json': man('0.5.8') }); r = await U.apply(d, github(REPO('0.5.8')), '0.5.8');
  ok(r.written === 0 && !d.log.length, 'nothing is written when the installed version is the newest');
  // nothing is changed when something is wrong
  const untouched = async (dirFiles, gh, cur, re, n) => { const x = folder(dirFiles); try { await U.apply(x, gh, cur); ok(false, n + ' (no error)'); } catch (e) { ok(re.test(e.message) && !x.log.length, n + ': ' + e.message); } };
  await untouched({ 'manifest.json': JSON.stringify({ name: 'Some Other Extension', version: '1.0' }) }, github(REPO('0.5.8')), '0.5.6', /another extension/, 'a folder of another extension is refused');
  await untouched({ 'notes.txt': 'x' }, github(REPO('0.5.8')), '0.5.6', /no manifest\.json/, 'a folder without a manifest is refused');
  await untouched({ 'manifest.json': man('0.4.1') }, github(REPO('0.5.8')), '0.5.6', /v0\.4\.1, but v0\.5\.6 is running/, 'an old copy of ApplyPilot that is not the running one is refused');
  await untouched({ 'manifest.json': man('0.5.6') }, github(REPO('0.5.8'), { badSize: 'panel.js' }), '0.5.6', /incomplete\. Nothing was changed/, 'a cut-off download writes nothing');
  await untouched({ 'manifest.json': man('0.5.6') }, github(REPO('0.5.8'), { limit: true }), '0.5.6', /limiting requests/, 'GitHub\'s request limit is said plainly');
  await untouched({ 'manifest.json': man('0.5.6') }, github(REPO('0.5.8'), { truncated: true }), '0.5.6', /incomplete file list/, 'an incomplete file list writes nothing');
  await untouched({ 'manifest.json': man('0.5.6') }, github({ 'manifest.json': man('0.5.8'), 'readme.md': 'x' }), '0.5.6', /does not look like ApplyPilot/, 'a repository without panel.js writes nothing');
  { const evil = REPO('0.5.8'); evil['../outside.js'] = 'x'; evil['a/../../b.js'] = 'x'; const x = folder({ 'manifest.json': man('0.5.6') }); await U.apply(x, github(evil), '0.5.6'); ok(!x.log.some(p => /\.\./.test(p)) && x.log.length === 6, 'a path that leaves the folder is never written'); }
  // the panel
  const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8'), src = fs.readFileSync(path.join(dir, 'update.js'), 'utf8');
  ok(['updateCheck', 'updateNow', 'updateReload', 'updateFolder', 'updateStatus', 'updateInstalled', 'updateNotes'].every(id => html.includes('id="' + id + '"')) && /<script src="update\.js"><\/script>/.test(html), 'Settings has the Updates block and loads update.js');
  ok(/chrome\.runtime\.reload\(\)/.test(src) && /showDirectoryPicker\(\{ id: 'applypilot', mode: 'readwrite' \}\)/.test(src), 'reload and folder choice are wired');
  ok(!/chrome\.storage\.local\.(clear|remove)/.test(src), 'the updater never clears stored settings');
  console.log(bad ? bad + ' FAILED' : 'update: all passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
