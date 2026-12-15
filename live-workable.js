// Live check: Workable masked date box, resume import and resume upload. Uses a dummy PDF; never submits.
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path'), os = require('os');
const { fn } = require('./lib/page');
const URL = process.env.WORKABLE_URL || 'https://apply.workable.com/c9staff/j/43EB763A6D/apply/';
function mkpdf() {
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', null, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  const lines = ['Test Person', 'Software Developer', 'Email: test.person@example.com', 'Experience', 'Developer, Example Company, January 2020 - December 2023', 'Education', 'BSc Computer Science, Example University, 2016 - 2019'];
  const s = 'BT /F1 12 Tf 72 720 Td 16 TL ' + lines.map(l => '(' + l + ') Tj T*').join(' ') + ' ET'; objs[3] = '<</Length ' + s.length + '>>\nstream\n' + s + '\nendstream';
  let out = '%PDF-1.4\n'; const off = []; objs.forEach((o, i) => { off.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = out.length; out += 'xref\n0 6\n0000000000 65535 f \n' + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF\n'; return Buffer.from(out, 'latin1');
}
const pdf = mkpdf(); const att = { name: 'Test Person Resume & Profile.pdf', type: 'application/pdf', size: pdf.length, base64: pdf.toString('base64'), lastModified: Date.now() };
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-')), args: ['--no-first-run'] });
  const open = async (fresh) => {
    const p = await (fresh ? await b.createBrowserContext() : b).newPage(); await p.setViewport({ width: 1300, height: 1000 }); await p.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 }); await new Promise(r => setTimeout(r, 3000));
    const c = await p.createCDPSession(); const { frameTree } = await c.send('Page.getFrameTree'); const { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 't' });
    const ev = async x => { const r = await c.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
    await ev('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
    return { p, ev, scan: () => ev('__scan()'), fill: items => ev('__fill(' + JSON.stringify(items) + ',location.href)') };
  };
  const file = f => [{ id: f.id, value: att.name, type: 'file', i: 0, question: f.question, options: [], manual: true, attachment: att, recoverable: true }];
  // 1. date box
  let s = await open(); let r = await s.scan(); const d = r.fields.find(f => f.datePicker);
  if (!d) console.log('SKIP this form has no date box');
  else {
    const res = await s.fill([{ id: d.id, value: '12/18/2026', type: d.type, i: 0, question: d.question, options: [], datePicker: true, dateFormat: d.dateFormat, recoverable: true }]);
    console.log('date result:', res); ok(res[0] === 'Filled', 'masked date filled');
    const r2 = await s.scan(); const old = new Set(r.fields.map(f => f.question));
    ok(!r2.fields.some(f => !old.has(f.question)), 'no new questions after the date fill (calendar closed)');
  }
  // 2. resume upload
  const up = r.fields.find(f => f.type === 'file' && /^Resume$/.test(f.question)); let t = Date.now(); let res = await s.fill(file(up));
  console.log('resume result:', res, ((Date.now() - t) / 1000).toFixed(1) + 's'); ok(res[0] === 'Filled', 'resume upload confirmed'); ok(Date.now() - t < 15000, 'confirmed without waiting out the timeout');
  await s.p.close();
  // 3. resume import (fresh page)
  s = await open(true); r = await s.scan(); const im = r.fields.find(f => /Resume import/.test(f.question)); t = Date.now(); res = await s.fill(file(im));
  console.log('import result:', res, ((Date.now() - t) / 1000).toFixed(1) + 's'); ok(res[0] === 'Filled', 'resume import confirmed'); ok(Date.now() - t < 15000, 'confirmed without waiting out the timeout');
  await b.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
