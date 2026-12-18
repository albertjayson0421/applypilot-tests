// Live check: an application form shown in a popup (jobs.workable.com "Apply now"). Scan and fill must not close the popup. Never submits.
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path'), os = require('os');
const { fn } = require('./lib/page');
const URL = process.env.JOBS_URL || 'https://jobs.workable.com/view/mfnGehRfazib28xRFQMN14/remote-contractor-senior-software-engineer';
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-')), args: ['--no-first-run'] });
  const p = await b.newPage(); await p.setViewport({ width: 1300, height: 1000 }); await p.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 }); await new Promise(r => setTimeout(r, 3000));
  await p.click('[data-ui="cookie-consent-decline"]').catch(() => {}); await new Promise(r => setTimeout(r, 1000));
  await p.click('[data-ui="overview-apply-now"]'); await new Promise(r => setTimeout(r, 6000));
  const c = await p.createCDPSession(); const { frameTree } = await c.send('Page.getFrameTree'); const { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 't' });
  const ev = async x => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
  await ev('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
  const formOpen = () => ev('!!document.querySelector("dialog[open] form, [aria-modal=true] form")');
  ok(await formOpen(), 'the application popup is open');
  let r;
  for (let i = 1; i <= 2; i++) { r = JSON.parse(await ev('__scan().then(JSON.stringify)')); await new Promise(x => setTimeout(x, 1500)); ok(await formOpen(), 'scan ' + i + ': ' + r.fields.length + ' fields, popup still open'); }
  console.log(r.fields.map(f => f.type + ' | ' + f.question.slice(0, 60) + (f.options?.length ? ' [' + f.options.length + ']' : '')).join('\n'));
  ok(!r.fields.some(f => /experience on this website/i.test(f.question)), 'the switched-off survey is not a question');
  const items = []; const add = (f, value) => f && items.push({ id: f.id, value, type: f.type, i: items.length, question: f.question, options: f.options || [], datePicker: f.datePicker, dateFormat: f.dateFormat, recoverable: true });
  add(r.fields.find(f => /first name/i.test(f.question)), 'Test'); const cb = r.fields.find(f => f.options?.length > 1 && !/radio|checkbox/.test(f.type)); const o1 = cb?.options[1]; add(cb, typeof o1 === 'string' ? o1 : o1?.label || o1?.text || o1?.value); add(r.fields.find(f => f.datePicker), '01/15/2027');
  const res = await ev('__fill(' + JSON.stringify(items) + ',location.href)'); await new Promise(x => setTimeout(x, 1500));
  console.log('fill:', items.map((x, i) => x.question.slice(0, 40) + ' => ' + res[i]).join('\n      '));
  ok(items.length && res.every(x => x === 'Filled'), 'text, dropdown and date filled'); ok(await formOpen(), 'popup still open after the fill');
  await b.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
