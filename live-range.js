// Live check (network + local Chrome): slider questions (input type=range) on a public Teamtailor form.
// Scans, fills the two sliders only, checks what the site shows. Never submits.
// Usage: node live-range.js   Env: CHROME_PATH, PAGE_URL, HOST_RESOLVER_RULES
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path'), os = require('os');
const { fn } = require('./lib/page');
(async () => {
  const rules = process.env.HOST_RESOLVER_RULES;
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-')), args: ['--no-first-run', ...(rules ? ['--host-resolver-rules=' + rules] : [])] });
  const p = await b.newPage(); await p.setViewport({ width: 1300, height: 1000 });
  await p.goto(process.env.PAGE_URL || 'https://careers.victoriametrics.com/jobs/592627-technical-expert-engineer-apac-remote/applications/new', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 3000));
  const c = await p.createCDPSession(); const { frameTree } = await c.send('Page.getFrameTree'); const { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 't' });
  const ev = async x => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
  await ev('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
  let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
  const r = await ev('__scan()'); const sl = r.fields.filter(x => x.type === 'range');
  console.log('sliders:', JSON.stringify(sl.map(x => ({ q: x.question.slice(0, 60), existing: x.existing, range: x.range }))));
  ok(sl.length >= 2, 'slider questions scanned: ' + sl.length);
  ok(sl.every(x => !x.existing), 'an untouched slider is not "already filled"');
  ok(sl.every(x => x.range && x.range.max > 0), 'slider limits are read');
  const shown = () => p.evaluate(() => Array.from(document.querySelectorAll('input[type=range]')).map(e => ({ value: e.value, text: e.closest('[data-controller]')?.querySelector('[data-forms--inputs--range-target=value]')?.textContent.trim(), handle: e.parentElement.querySelector('.rangeslider__handle')?.style.left, fill: e.parentElement.querySelector('.rangeslider__fill')?.style.width, nr: e.closest('[data-controller]')?.querySelector('input[type=number]')?.value })));
  console.log('before:', JSON.stringify(await shown()));
  const want = ['8', '5'];
  const res = await ev('__fill(' + JSON.stringify(sl.slice(0, 2).map((f, i) => ({ id: f.id, value: want[i], type: f.type, i, question: f.question, options: [], recoverable: true }))) + ',location.href)');
  console.log('fill result:', res); await new Promise(r => setTimeout(r, 500));
  const after = await shown(); console.log('after:', JSON.stringify(after));
  ok(res.every(x => x === 'Filled'), 'both sliders report Filled');
  ok(after[0].value === '8' && after[1].value === '5', 'the form holds 8 and 5');
  ok(after[0].text === '8' && after[1].text === '5', 'the site shows 8 and 5 beside the sliders');
  const again = await ev('__scan()'); const sl2 = again.fields.filter(x => x.type === 'range');
  ok(sl2.slice(0, 2).every(x => x.existing) && sl2[0].existingValue === '8', 'a rescan reads the sliders as answered');
  await b.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
