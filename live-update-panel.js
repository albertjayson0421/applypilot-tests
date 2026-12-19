// Live check (network + local Chrome): the Updates block of the real panel page, loaded as an extension from a throw-away copy
// that pretends to be v0.0.1. The folder choice is answered with a private browser folder (no dialog can be clicked by a script),
// so the real download, the real file writes and the stored folder are exercised. Nothing in the real extension folder is touched.
// Usage: node live-update-panel.js   Env: CHROME_PATH
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path'), os = require('os');
const ext = require('./ext');
(async () => {
  let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'ap-ext-'));
  fs.cpSync(ext, copy, { recursive: true, filter: s => !/[\\/]\.git([\\/]|$)/.test(s) });
  const m = JSON.parse(fs.readFileSync(path.join(copy, 'manifest.json'), 'utf8')); m.version = '0.0.1'; fs.writeFileSync(path.join(copy, 'manifest.json'), JSON.stringify(m));
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, pipe: true, enableExtensions: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-')), args: ['--no-first-run'] });
  const id = await b.installExtension(copy);
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => {
    window.showDirectoryPicker = async () => { const root = await navigator.storage.getDirectory(); const d = await root.getDirectoryHandle('ApplyPilot', { create: true });
      const w = await (await d.getFileHandle('manifest.json', { create: true })).createWritable(); await w.write(JSON.stringify({ name: 'ApplyPilot AI', version: '0.0.1' })); await w.close(); return d; };
    chrome.runtime.reload = () => { window.__reloaded = true; };
  });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('chrome-extension://' + id + '/panel.html', { waitUntil: 'load' });
  const txt = sel => p.$eval(sel, e => e.textContent), hidden = sel => p.$eval(sel, e => e.hidden);
  ok((await txt('#updateInstalled')) === 'Installed: v0.0.1', 'the installed version is shown');
  await p.waitForFunction(() => /is available/.test(document.getElementById('updateStatus').textContent), { timeout: 30000 });
  const status = await txt('#updateStatus'); const v = (status.match(/v([\d.]+) is available/) || [])[1];
  ok(!!v, 'opening the panel finds the newer version on GitHub by itself: ' + status);
  ok((await txt('header .version')).includes('→ v' + v) && !(await hidden('#updateNow')), 'the header shows it and Update now appears');
  ok(/^### v/.test(await txt('#updateNotes')), 'what changed is listed');
  await p.evaluate(() => document.querySelector('[data-page=settings]').click());
  await p.click('#updateNow');
  await p.waitForFunction(() => /was written|Nothing was changed|could not|HTTP|limiting/.test(document.getElementById('updateStatus').textContent), { timeout: 120000 });
  const done = await txt('#updateStatus'); console.log('status:', done);
  ok(new RegExp('^Version v' + v.replace(/\./g, '\\.') + ' was written to the folder \\(\\d+ files\\)').test(done), 'Update now downloads and writes the files');
  const got = await p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('ApplyPilot'); const out = {}; for await (const [n, h] of d.entries()) out[n] = h.kind === 'file' ? (await h.getFile()).size : 'dir';
    out.version = JSON.parse(await (await (await d.getFileHandle('manifest.json')).getFile()).text()).version; const ic = await (await d.getDirectoryHandle('icons')).getFileHandle('icon128.png'); out.icon = (await ic.getFile()).size; return out; });
  console.log('folder:', JSON.stringify(got));
  ok(got.version === v && got['panel.js'] > 100000 && got.icons === 'dir' && got.icon > 100, 'the chosen folder holds v' + v + ' with scripts and icons');
  ok(!(await hidden('#updateReload')) && (await hidden('#updateNow')), 'Reload extension is offered');
  await p.click('#updateReload'); ok(await p.evaluate(() => window.__reloaded === true), 'Reload extension asks Chrome to reload the extension');
  const saved = await p.evaluate(() => new Promise(res => { const r = indexedDB.open('applypilot-update', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('folder'); q.onsuccess = () => res(q.result?.name || null); }; }));
  ok(saved === 'ApplyPilot', 'the folder is remembered for the next update');
  ok(!errors.length, 'no script errors on the panel page' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await b.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
