// v0.5.31: Profile has View buttons for the saved resume, cover letter, prompt file and resume text. Each opens the saved content
// in a new tab (read from local storage, nothing is fetched) and is shown only when there is something to view.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const PDF = '%PDF-1.4 dummy resume for a test';
const mk = async (extra = {}) => {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] }, ...extra };
  const opened = [], blobs = new Map(), net = [];
  w.URL.createObjectURL = b => { const u = 'blob:chrome-extension://x/' + (blobs.size + 1); blobs.set(u, b); return u; };
  w.fetch = async u => { net.push(u); return { ok: false, status: 404, json: async () => ({}) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ id: 1, url: 'https://board.example.com/jobs', title: 'Jobs' }], create: async o => { opened.push(o.url); } }, scripting: { executeScript: async () => [] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const x of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, x), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id);
  const read = u => new Promise(res => { const b = blobs.get(u), r = new w.FileReader(); r.onload = () => res({ type: b.type, text: Buffer.from(r.result).toString('utf8') }); r.readAsArrayBuffer(b); });
  const idle = async () => { await wait(80); for (let i = 0; i < 200 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  return { w, $, opened, read, net, store, idle };
};
(async () => {
  let p = await mk();
  ok(['viewResume', 'viewCover', 'viewTailor', 'viewResumeText'].every(id => p.$(id) && p.$(id).hidden), 'nothing saved: no View button is shown');
  ok(p.$('removeResume') && p.$('removeCover') && p.$('removeTailor'), 'the Remove buttons are still there');
  p.$('resume').value = 'Jane Doe\nPython developer'; p.$('resume').dispatchEvent(new p.w.Event('input', { bubbles: true })); await wait(30);
  ok(!p.$('viewResumeText').hidden, 'typing resume text shows View resume text');
  p.$('viewResumeText').click(); await wait(30);
  let f = await p.read(p.opened[0]);
  ok(p.opened.length === 1 && /^text\/plain/.test(f.type) && f.text === 'Jane Doe\nPython developer', 'View resume text opens the text in a new tab');

  p = await mk({ resumeAttachment: { name: 'Jane_Doe_Resume.pdf', type: 'application/pdf', size: PDF.length, base64: Buffer.from(PDF).toString('base64') }, tailor: { on: true, prompt: { name: 'prompt.md', text: 'Tailor my resume. Ünïcode ok.' }, folder: '' } });
  ok(!p.$('viewResume').hidden && !p.$('viewTailor').hidden && p.$('viewCover').hidden && p.$('viewResumeText').hidden, 'saved resume and prompt file: their View buttons show; cover letter and resume text have none');
  p.$('viewResume').click(); await wait(30);
  f = await p.read(p.opened[0]);
  ok(f.type === 'application/pdf' && f.text === PDF, 'View saved resume opens the saved PDF, byte for byte');
  p.$('viewTailor').click(); await wait(30);
  f = await p.read(p.opened[1]);
  ok(/^text\/plain/.test(f.type) && f.text === 'Tailor my resume. Ünïcode ok.', 'View prompt file opens the prompt text');
  ok(!p.net.length, 'viewing sends nothing over the network');
  p.$('removeResume').click(); await p.idle();
  ok(p.$('viewResume').hidden && !p.store.resumeAttachment, 'after Remove saved resume the View button is gone');

  p = await mk({ coverAttachment: { name: 'cover.pdf', type: 'application/pdf', size: PDF.length, base64: Buffer.from(PDF).toString('base64') } });
  ok(!p.$('viewCover').hidden && p.$('viewResume').hidden, 'a saved cover letter shows View saved cover letter');
  p.$('viewCover').click(); await wait(30);
  ok(p.opened.length === 1 && (await p.read(p.opened[0])).text === PDF, 'View saved cover letter opens the saved file');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
