// Adds or updates a regression fixture (fixtures/<name>/form.html + meta.json + expected.json).
//   node add-fixture.js <name> --report <applypilot-report-....json> [--note "what went wrong"]
//   node add-fixture.js <name> --url <job form url> [--click "Apply for this job"] [--wait 5000] [--note "..."]   (headless Chrome, never submits;
//                                                                         --wait: milliseconds for parts of the form that load later)
//   node add-fixture.js <name> --accept     re-accept the current scan result after an intended change
// expected.json is the scan result at the time it is written: review it, and edit it by hand to the CORRECT
// result when adding a site that currently scans wrong, so the test fails until the fix lands.
const fs = require('fs'); const path = require('path'); const os = require('os');
const { fn, scanHtml, summary } = require('./lib/page');
const ext = require('./ext');
const args = process.argv.slice(2); const name = args[0];
const opt = k => { const i = args.indexOf('--' + k); return i > 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : undefined; };
if (!name || name.startsWith('--') || !/^[a-z0-9][a-z0-9._-]*$/i.test(name)) { console.log('Usage: node add-fixture.js <name> (--report <file> | --url <url> [--click text] | --accept) [--note text]'); process.exit(1); }
const dir = path.join(__dirname, 'fixtures', name);
const version = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8')).version;
const show = f => `${f.required ? '*' : ' '} ${f.question} (${f.type}${f.existing ? ', existing' : ''}${f.manual ? ', manual' : ''}${f.options ? ', ' + f.options + ' options' : ''})`;

async function capture(url, click) {
  const puppeteer = require('puppeteer-core');
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-fx-')), args: ['--no-first-run', ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : [])] });
  try {
    const p = await b.newPage(); await p.setUserAgent((await b.userAgent()).replace('HeadlessChrome', 'Chrome')); await p.setViewport({ width: 1300, height: 1000 });
    await p.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    if (typeof click === 'string') {
      let done = false;
      for (let i = 0; i < 20 && !done; i++) {
        for (const f of p.frames()) { done = await f.evaluate(t => { const x = [...document.querySelectorAll('button,a,[role=button]')].find(x => x.textContent.trim().toLowerCase().includes(t)); if (x) { x.click(); return true; } return false; }, click.toLowerCase()).catch(() => false); if (done) break; }
        if (!done) await new Promise(r => setTimeout(r, 500));
      }
      if (!done) throw Error('No button or link containing "' + click + '"');
    }
    let best = null;
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, i ? 500 : 1500));
      for (const f of p.frames()) { const n = await f.evaluate(() => [...document.querySelectorAll('input,select,textarea,[role=combobox]')].filter(e => e.getClientRects().length && e.type !== 'hidden').length).catch(() => 0); if (!best || n > best.n) best = { f, n }; }
      if (best && best.n >= 2) break;
    }
    if (!best || !best.n) throw Error('No visible form controls found');
    await new Promise(r => setTimeout(r, Number(opt('wait')) || 0));
    const snap = await best.f.evaluate('(' + fn('snapshotForm') + ')([])');
    return { snap, pageUrl: url };
  } finally { await b.close(); }
}

(async () => {
  let meta = fs.existsSync(path.join(dir, 'meta.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) : null;
  if (opt('report') || opt('url')) {
    let snap, pageUrl, source;
    if (opt('report')) {
      const rep = JSON.parse(fs.readFileSync(opt('report'), 'utf8'));
      if (!rep.snapshot?.html) throw Error('Report has no form copy' + (rep.snapshot?.error ? ': ' + rep.snapshot.error : ''));
      snap = rep.snapshot; pageUrl = rep.page?.url; source = 'report from v' + rep.version;
    } else { ({ snap, pageUrl } = await capture(opt('url'), opt('click'))); source = 'live capture'; }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'form.html'), snap.html);
    meta = { url: snap.url, pageUrl, source, captured: new Date().toISOString().slice(0, 10), extensionVersion: version, truncated: !!snap.truncated, shadowHosts: snap.shadowHosts || 0, note: typeof opt('note') === 'string' ? opt('note') : meta?.note || '' };
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  } else if (!opt('accept')) { console.log('Give --report, --url or --accept'); process.exit(1); }
  if (!meta) throw Error('No fixture named ' + name);
  const fields = summary((await scanHtml(fs.readFileSync(path.join(dir, 'form.html'), 'utf8'), meta.url)).fields);
  const file = path.join(dir, 'expected.json');
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  fs.writeFileSync(file, JSON.stringify(fields, null, 1) + '\n');
  if (opt('accept') && meta.knownIssue) { delete meta.knownIssue; fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n'); console.log('knownIssue cleared.'); }
  console.log(`${name}: ${fields.length} fields scanned with v${version} (${meta.url})${meta.truncated ? ' [form copy truncated]' : ''}${meta.shadowHosts ? ' [' + meta.shadowHosts + ' shadow DOM hosts]' : ''}`);
  console.log(fields.map(show).join('\n'));
  if (old) console.log(`expected.json updated (was ${old.length} fields).`);
  console.log('Review the list above. If a field is wrong, edit fixtures/' + name + '/expected.json to the correct result.');
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
